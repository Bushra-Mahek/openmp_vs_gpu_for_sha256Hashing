#include <cstdio>
#include <cstdlib>
#include <chrono>
#include <cstring>
#include "benchmark.h"

__global__ void verify_kernel(unsigned int count, const sha_byte* target, unsigned int* found) {
    unsigned int index=blockIdx.x*blockDim.x+threadIdx.x+1;
    if(index<=count){
        sha_byte digest[32]; hash_candidate(index,digest);
        if(digest_equal(digest,target)) atomicMin(found,index);
    }
}

#define CUDA_CHECK(call) do { cudaError_t e=(call); if(e!=cudaSuccess){std::fprintf(stderr,"CUDA error %s:%d: %s\n",__FILE__,__LINE__,cudaGetErrorString(e));return 1;} } while(0)
int main(int argc,char**argv) {
    const unsigned int all_sizes[]={10000,100000,1000000,5000000};
    unsigned int sizes[4];int size_count=4;unsigned int requested_size=0;bool status_only=false;
    for(int a=1;a<argc;++a){
        if(std::strcmp(argv[a],"--status")==0)status_only=true;
        else if(std::strcmp(argv[a],"--size")==0&&a+1<argc)requested_size=(unsigned int)std::strtoul(argv[++a],0,10);
        else {std::fprintf(stderr,"Usage: benchmark_cuda.exe [--status] [--size 10000|100000|1000000|5000000]\n");return 64;}
    }
    int device=0; cudaDeviceProp prop;
    CUDA_CHECK(cudaGetDeviceProperties(&prop,device));
    std::printf("Device: %s (compute capability %d.%d)\n",prop.name,prop.major,prop.minor);
    if(status_only){std::printf("STATUS_JSON:{\"device\":\"%s\",\"computeCapability\":\"%d.%d\"}\n",prop.name,prop.major,prop.minor);return 0;}
    if(requested_size){bool valid=false;for(int j=0;j<4;++j)if(requested_size==all_sizes[j])valid=true;if(!valid){std::fprintf(stderr,"Unsupported workload size.\n");return 64;}sizes[0]=requested_size;size_count=1;}
    else for(int j=0;j<4;++j)sizes[j]=all_sizes[j];
    for(int i=0;i<size_count;++i){unsigned int n=sizes[i],target_index=n;sha_byte host_target[32];hash_candidate(target_index,host_target);
        std::chrono::steady_clock::time_point total_start=std::chrono::steady_clock::now();
        sha_byte *device_target=0;unsigned int *device_found=0,host_found=0xffffffffU;
        cudaEvent_t start,stop;CUDA_CHECK(cudaEventCreate(&start));CUDA_CHECK(cudaEventCreate(&stop));
        CUDA_CHECK(cudaMalloc((void**)&device_target,32));CUDA_CHECK(cudaMalloc((void**)&device_found,sizeof(unsigned int)));
        CUDA_CHECK(cudaMemcpy(device_target,host_target,32,cudaMemcpyHostToDevice));CUDA_CHECK(cudaMemcpy(device_found,&host_found,sizeof(unsigned int),cudaMemcpyHostToDevice));
        unsigned int block=256,grid=(n+block-1)/block;
        CUDA_CHECK(cudaEventRecord(start));verify_kernel<<<grid,block>>>(n,device_target,device_found);CUDA_CHECK(cudaGetLastError());CUDA_CHECK(cudaEventRecord(stop));CUDA_CHECK(cudaEventSynchronize(stop));
        float kernel_ms=0;CUDA_CHECK(cudaEventElapsedTime(&kernel_ms,start,stop));CUDA_CHECK(cudaMemcpy(&host_found,device_found,sizeof(unsigned int),cudaMemcpyDeviceToHost));
        std::printf("%u candidates: CUDA kernel %.3f ms, found %u (%s)\n",n,kernel_ms,host_found,host_found==target_index?"PASS":"FAIL");
        CUDA_CHECK(cudaFree(device_found));CUDA_CHECK(cudaFree(device_target));CUDA_CHECK(cudaEventDestroy(start));CUDA_CHECK(cudaEventDestroy(stop));
        std::chrono::steady_clock::time_point total_stop=std::chrono::steady_clock::now();
        double total_ms=std::chrono::duration<double,std::milli>(total_stop-total_start).count();
        std::printf("  total CUDA time (alloc + transfers + kernel + cleanup): %.3f ms\n",total_ms);
        std::printf("RESULT_JSON:{\"candidates\":%u,\"targetIndex\":%u,\"kernelMs\":%.6f,\"totalMs\":%.6f,\"blocks\":%u,\"threadsPerBlock\":%u,\"found\":%u,\"correct\":%s}\n",n,target_index,kernel_ms,total_ms,grid,block,host_found,host_found==target_index?"true":"false");
        if(host_found!=target_index)return 3;
    }
    return 0;
}
