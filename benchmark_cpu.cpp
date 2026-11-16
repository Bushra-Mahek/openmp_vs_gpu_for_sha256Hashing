#include <iostream>
#include <iomanip>
#include <sstream>
#include <fstream>
#include <vector>
#include <chrono>
#include <cstdlib>
#include <cstring>
#ifdef _OPENMP
#include <omp.h>
#endif
#include "benchmark.h"

static std::string hex_digest(const sha_byte d[32]) { std::ostringstream s; for(int i=0;i<32;++i) s<<std::hex<<std::setw(2)<<std::setfill('0')<<(unsigned)d[i]; return s.str(); }
static unsigned long long run_seq(unsigned int n,const sha_byte target[32]) { unsigned long long found=0; for(unsigned int i=1;i<=n;++i){sha_byte d[32];hash_candidate(i,d);if(digest_equal(d,target))found=i;} return found; }
static unsigned long long run_omp(unsigned int n,const sha_byte target[32]) {
    unsigned long long found=0;
#ifdef _OPENMP
#pragma omp parallel for reduction(max:found) schedule(static,1)
#endif
    for(long long i=1;i<=(long long)n;++i){sha_byte d[32];hash_candidate((unsigned int)i,d);if(digest_equal(d,target))found=(unsigned long long)i;}
    return found;
}
int main(int argc,char**argv) {
    const unsigned int all_sizes[]={10000,100000,1000000,5000000};
    unsigned int sizes[4]; int size_count=4, trials=3; bool no_csv=false;
    unsigned int requested_size=0;
    for(int a=1;a<argc;++a){
        if(std::strcmp(argv[a],"--status")==0){
#ifdef _OPENMP
            std::cout<<"STATUS_JSON:{\"sequential\":true,\"openmp\":true,\"compiler\":\"OpenMP enabled\"}\n";
#else
            std::cout<<"STATUS_JSON:{\"sequential\":true,\"openmp\":false,\"compiler\":\"OpenMP not enabled\"}\n";
#endif
            return 0;
        } else if(std::strcmp(argv[a],"--size")==0 && a+1<argc){requested_size=(unsigned int)std::strtoul(argv[++a],0,10);}
        else if(std::strcmp(argv[a],"--trials")==0 && a+1<argc){trials=std::atoi(argv[++a]);}
        else if(std::strcmp(argv[a],"--no-csv")==0){no_csv=true;}
        else {std::cerr<<"Usage: benchmark_cpu.exe [--status] [--size 10000|100000|1000000|5000000] [--trials 1..10] [--no-csv]\n";return 64;}
    }
    if(trials<1||trials>10){std::cerr<<"Trials must be between 1 and 10.\n";return 64;}
    if(requested_size){bool valid=false;for(int j=0;j<4;++j)if(requested_size==all_sizes[j])valid=true;if(!valid){std::cerr<<"Unsupported workload size.\n";return 64;}sizes[0]=requested_size;size_count=1;}
    else for(int j=0;j<4;++j)sizes[j]=all_sizes[j];
    sha_byte abc[3]={'a','b','c'}, vector[32]; sha256_short(abc,3,vector);
    const std::string expected="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    if(hex_digest(vector)!=expected){std::cerr<<"SHA-256 test vector failed\n";return 2;}
    std::cout<<"SHA-256 test vector: PASS\n";
    std::ofstream csv;
    if(!no_csv)csv.open("results/cpu_results.csv");
#ifdef _OPENMP
    csv<<"candidates,target_index,sequential_ms,openmp_ms,sequential_cps,openmp_cps,correctness,trials\n";
#else
    csv<<"candidates,target_index,sequential_ms,openmp_ms,sequential_cps,openmp_cps,correctness,trials\n";
#endif
    for(int si=0;si<size_count;++si){ unsigned int n=sizes[si],target_index=n;
        sha_byte target[32];hash_candidate(target_index,target);
        double seq_sum=0,omp_sum=0; unsigned long long s=0,p=0; bool ok=true;
        for(int t=0;t<trials;++t){
            std::chrono::steady_clock::time_point a=std::chrono::steady_clock::now();s=run_seq(n,target);std::chrono::steady_clock::time_point b=std::chrono::steady_clock::now();
#ifdef _OPENMP
            std::chrono::steady_clock::time_point c=std::chrono::steady_clock::now();p=run_omp(n,target);std::chrono::steady_clock::time_point d=std::chrono::steady_clock::now();
            seq_sum+=std::chrono::duration<double,std::milli>(b-a).count();omp_sum+=std::chrono::duration<double,std::milli>(d-c).count();ok=ok&&(s==target_index&&p==target_index&&s==p);
#else
            seq_sum+=std::chrono::duration<double,std::milli>(b-a).count();ok=ok&&(s==target_index);
#endif
        }
        double sm=seq_sum/trials,pm=omp_sum/trials;
#ifdef _OPENMP
        std::cout<<n<<" candidates: seq="<<sm<<" ms OpenMP="<<pm<<" ms result="<<(ok?"PASS":"FAIL")<<"\n";
        if(!no_csv)csv<<n<<","<<target_index<<","<<std::fixed<<std::setprecision(3)<<sm<<","<<pm<<","<<(n/(sm/1000.0))<<","<<(n/(pm/1000.0))<<","<<(ok?"PASS":"FAIL")<<","<<trials<<"\n";
        std::cout<<"RESULT_JSON:{\"candidates\":"<<n<<",\"targetIndex\":"<<target_index<<",\"sequentialMs\":"<<sm<<",\"openmpMs\":"<<pm<<",\"sequentialCps\":"<<(n/(sm/1000.0))<<",\"openmpCps\":"<<(n/(pm/1000.0))<<",\"correct\":"<<(ok?"true":"false")<<",\"openmpAvailable\":true}\n";
#else
        std::cout<<n<<" candidates: seq="<<sm<<" ms; OpenMP unavailable; result="<<(ok?"PASS":"FAIL")<<"\n";
        if(!no_csv)csv<<n<<","<<target_index<<","<<std::fixed<<std::setprecision(3)<<sm<<",NA,"<<(n/(sm/1000.0))<<",NA,"<<(ok?"PASS":"FAIL")<<","<<trials<<"\n";
        std::cout<<"RESULT_JSON:{\"candidates\":"<<n<<",\"targetIndex\":"<<target_index<<",\"sequentialMs\":"<<sm<<",\"openmpMs\":null,\"sequentialCps\":"<<(n/(sm/1000.0))<<",\"openmpCps\":null,\"correct\":"<<(ok?"true":"false")<<",\"openmpAvailable\":false}\n";
#endif
        if(!ok)return 3;
    }
    if(!no_csv)std::cout<<"Results written to results/cpu_results.csv\n";
#ifndef _OPENMP
    std::cout<<"OpenMP: unavailable in this compiler configuration.\n";
#endif
    std::cout<<"GPU: unavailable in this environment (nvcc/MSVC not installed).\n";
    return 0;
}
