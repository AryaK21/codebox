#include <stdio.h>
typedef unsigned long long u;
u g(u a,u b){return b?g(b,a%b):a;}
int main(){u a,b;scanf("%llu %llu",&a,&b);u d=g(a,b);printf("%llu %llu\n",d,a/d*b);}
