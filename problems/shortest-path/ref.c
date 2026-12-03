#include <stdio.h>
#include <stdlib.h>
typedef long long ll;
typedef struct{ll d;int v;}H;
static H h[600000];int hn;
static int head[100005],nx[400005],to[400005];static ll wt[400005],dist[100005];
void push(ll d,int v){int i=hn++;while(i&&h[(i-1)/2].d>d){h[i]=h[(i-1)/2];i=(i-1)/2;}h[i].d=d;h[i].v=v;}
H pop(){H r=h[0],x=h[--hn];int i=0;for(;;){int c=2*i+1;if(c>=hn)break;if(c+1<hn&&h[c+1].d<h[c].d)c++;if(h[c].d>=x.d)break;h[i]=h[c];i=c;}h[i]=x;return r;}
int main(){int n,m,e=0;scanf("%d %d",&n,&m);for(int i=1;i<=n;i++){head[i]=-1;dist[i]=-1;}while(m--){int u,v;ll w;scanf("%d %d %lld",&u,&v,&w);to[e]=v;wt[e]=w;nx[e]=head[u];head[u]=e++;to[e]=u;wt[e]=w;nx[e]=head[v];head[v]=e++;}push(0,1);while(hn){H t=pop();if(dist[t.v]>=0)continue;dist[t.v]=t.d;for(int k=head[t.v];k>=0;k=nx[k])if(dist[to[k]]<0)push(t.d+wt[k],to[k]);}printf("%lld\n",dist[n]);}
