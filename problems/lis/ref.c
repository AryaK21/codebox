#include <stdio.h>
static int d[200005];
int main(){int n,len=0;scanf("%d",&n);while(n--){int x;scanf("%d",&x);int lo=0,hi=len;while(lo<hi){int m=(lo+hi)/2;if(d[m]<x)lo=m+1;else hi=m;}d[lo]=x;if(lo==len)len++;}printf("%d\n",len);}
