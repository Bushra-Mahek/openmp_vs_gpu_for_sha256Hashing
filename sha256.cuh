#ifndef SHA256_CUH
#define SHA256_CUH

// Small SHA-256 implementation shared by the host and CUDA device.
// It intentionally supports messages of at most 55 bytes (one SHA-256 block).
#ifdef __CUDACC__
#define SHA_HD __host__ __device__
#else
#define SHA_HD
#endif

typedef unsigned char sha_byte;
typedef unsigned int sha_u32;

SHA_HD static sha_u32 sha_rotr(sha_u32 x, sha_u32 n) { return (x >> n) | (x << (32 - n)); }

SHA_HD static void sha256_short(const sha_byte* input, int length, sha_byte digest[32]) {
    const sha_u32 k[64] = {
        0x428a2f98U,0x71374491U,0xb5c0fbcfU,0xe9b5dba5U,0x3956c25bU,0x59f111f1U,0x923f82a4U,0xab1c5ed5U,
        0xd807aa98U,0x12835b01U,0x243185beU,0x550c7dc3U,0x72be5d74U,0x80deb1feU,0x9bdc06a7U,0xc19bf174U,
        0xe49b69c1U,0xefbe4786U,0x0fc19dc6U,0x240ca1ccU,0x2de92c6fU,0x4a7484aaU,0x5cb0a9dcU,0x76f988daU,
        0x983e5152U,0xa831c66dU,0xb00327c8U,0xbf597fc7U,0xc6e00bf3U,0xd5a79147U,0x06ca6351U,0x14292967U,
        0x27b70a85U,0x2e1b2138U,0x4d2c6dfcU,0x53380d13U,0x650a7354U,0x766a0abbU,0x81c2c92eU,0x92722c85U,
        0xa2bfe8a1U,0xa81a664bU,0xc24b8b70U,0xc76c51a3U,0xd192e819U,0xd6990624U,0xf40e3585U,0x106aa070U,
        0x19a4c116U,0x1e376c08U,0x2748774cU,0x34b0bcb5U,0x391c0cb3U,0x4ed8aa4aU,0x5b9cca4fU,0x682e6ff3U,
        0x748f82eeU,0x78a5636fU,0x84c87814U,0x8cc70208U,0x90befffaU,0xa4506cebU,0xbef9a3f7U,0xc67178f2U
    };
    sha_byte block[64];
    if (length < 0 || length > 55) return;
    for (int i = 0; i < 64; ++i) block[i] = 0;
    for (int i = 0; i < length; ++i) block[i] = input[i];
    block[length] = 0x80;
    const unsigned long long bits = (unsigned long long)length * 8ULL;
    for (int i = 0; i < 8; ++i) block[63 - i] = (sha_byte)(bits >> (8 * i));
    sha_u32 w[64];
    for (int i = 0; i < 16; ++i) w[i] = ((sha_u32)block[4*i] << 24) | ((sha_u32)block[4*i+1] << 16) | ((sha_u32)block[4*i+2] << 8) | block[4*i+3];
    for (int i = 16; i < 64; ++i) {
        sha_u32 s0 = sha_rotr(w[i-15],7) ^ sha_rotr(w[i-15],18) ^ (w[i-15] >> 3);
        sha_u32 s1 = sha_rotr(w[i-2],17) ^ sha_rotr(w[i-2],19) ^ (w[i-2] >> 10);
        w[i] = w[i-16] + s0 + w[i-7] + s1;
    }
    sha_u32 a=0x6a09e667U,b=0xbb67ae85U,c=0x3c6ef372U,d=0xa54ff53aU;
    sha_u32 e=0x510e527fU,f=0x9b05688cU,g=0x1f83d9abU,h=0x5be0cd19U;
    for (int i = 0; i < 64; ++i) {
        sha_u32 s1=sha_rotr(e,6)^sha_rotr(e,11)^sha_rotr(e,25), ch=(e&f)^(~e&g);
        sha_u32 t1=h+s1+ch+k[i]+w[i];
        sha_u32 s0=sha_rotr(a,2)^sha_rotr(a,13)^sha_rotr(a,22), maj=(a&b)^(a&c)^(b&c);
        sha_u32 t2=s0+maj;
        h=g; g=f; f=e; e=d+t1; d=c; c=b; b=a; a=t1+t2;
    }
    const sha_u32 state[8]={a+0x6a09e667U,b+0xbb67ae85U,c+0x3c6ef372U,d+0xa54ff53aU,e+0x510e527fU,f+0x9b05688cU,g+0x1f83d9abU,h+0x5be0cd19U};
    for (int i=0;i<8;++i) { digest[4*i]=(sha_byte)(state[i]>>24); digest[4*i+1]=(sha_byte)(state[i]>>16); digest[4*i+2]=(sha_byte)(state[i]>>8); digest[4*i+3]=(sha_byte)state[i]; }
}

#undef SHA_HD
#endif
