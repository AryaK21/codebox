#include <stdio.h>
static long long dp[10005];
int main(){int n,W;scanf("%d %d",&n,&W);while(n--){int w;long long v;scanf("%d %lld",&w,&v);for(int c=W;c>=w;c--)if(dp[c-w]+v>dp[c])dp[c]=dp[c-w]+v;}printf("%lld\n",dp[W]);}
