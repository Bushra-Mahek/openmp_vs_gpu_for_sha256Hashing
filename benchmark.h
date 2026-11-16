#ifndef BENCHMARK_H
#define BENCHMARK_H
#include "sha256.cuh"

// Candidate indices are one-based: index 1 -> candidate00000001.
static void make_candidate(unsigned int index, char out[18]) {
    const char prefix[] = "candidate";
    for (int i=0;i<9;++i) out[i]=prefix[i];
    for (int i=16;i>=9;--i) { out[i]=(char)('0'+index%10); index/=10; }
    out[17]='\0';
}
static void hash_candidate(unsigned int index, sha_byte digest[32]) {
    char candidate[18]; make_candidate(index,candidate);
    sha256_short((const sha_byte*)candidate,17,digest);
}
static bool digest_equal(const sha_byte a[32], const sha_byte b[32]) {
    unsigned int different=0; for(int i=0;i<32;++i) different |= a[i]^b[i]; return different==0;
}
#endif
