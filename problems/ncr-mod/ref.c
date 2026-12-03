#include <stdio.h>
typedef long long ll;const ll M=1000000007;
static ll f[1000005],g[1000005];
ll pw(ll b,ll e){ll r=1;b%=M;while(e){if(e&1)r=r*b%M;b=b*b%M;e>>=1;}return r;}
int main(){int q;f[0]=1;for(int i=1;i<=1000000;i++)f[i]=f[i-1]*i%M;g[1000000]=pw(f[1000000],M-2);for(int i=1000000;i>0;i--)g[i-1]=g[i]*i%M;scanf("%d",&q);while(q--){int n,r;scanf("%d %d",&n,&r);printf("%lld\n",f[n]*g[r]%M*g[n-r]%M);}}
