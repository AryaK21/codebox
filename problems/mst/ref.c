#include <stdio.h>
#include <stdlib.h>
typedef long long ll;
typedef struct{int u,v;ll w;}E;
static E e[200005];static int p[100005];
int f(int x){while(p[x]!=x){p[x]=p[p[x]];x=p[x];}return x;}
int cmp(const void*a,const void*b){ll x=((E*)a)->w,y=((E*)b)->w;return x<y?-1:x>y;}
int main(){int n,m;scanf("%d %d",&n,&m);for(int i=1;i<=n;i++)p[i]=i;for(int i=0;i<m;i++)scanf("%d %d %lld",&e[i].u,&e[i].v,&e[i].w);qsort(e,m,sizeof(E),cmp);ll s=0;int c=0;for(int i=0;i<m;i++){int a=f(e[i].u),b=f(e[i].v);if(a!=b){p[a]=b;s+=e[i].w;c++;}}if(c==n-1)printf("%lld\n",s);else puts("IMPOSSIBLE");}
