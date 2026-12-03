#include <stdio.h>
int n;long long c;
void go(int col,int d1,int d2,int all){if(col==all){c++;return;}int av=all&~(col|d1|d2);while(av){int b=av&-av;av-=b;go(col|b,((d1|b)<<1)&all,(d2|b)>>1,all);}}
int main(){scanf("%d",&n);go(0,0,0,(1<<n)-1);printf("%lld\n",c);}
