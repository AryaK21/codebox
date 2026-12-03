#include <stdio.h>
int main(){int n;scanf("%d",&n);long long best=-4e18,cur=0,x;for(int i=0;i<n;i++){scanf("%lld",&x);cur=cur>0?cur+x:x;if(cur>best)best=cur;}printf("%lld\n",best);}
