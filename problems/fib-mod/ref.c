#include <stdio.h>
typedef unsigned long long u;const u M=1000000007ULL;
void f(u n,u*a,u*b){if(!n){*a=0;*b=1;return;}u x,y;f(n/2,&x,&y);u c=x*((2*y%M+M-x)%M)%M,d=(x*x+y*y)%M;if(n&1){*a=d;*b=(c+d)%M;}else{*a=c;*b=d;}}
int main(){u n,a,b;scanf("%llu",&n);f(n,&a,&b);printf("%llu\n",a);}
