#include <stdio.h>
#include <string.h>
static char a[2105],b[2105];static int d[2][2105];
int mn(int x,int y){return x<y?x:y;}
int main(){scanf("%s %s",a,b);int n=strlen(a),m=strlen(b);for(int j=0;j<=m;j++)d[0][j]=j;for(int i=1;i<=n;i++){int c=i&1,p=c^1;d[c][0]=i;for(int j=1;j<=m;j++)d[c][j]=mn(mn(d[p][j]+1,d[c][j-1]+1),d[p][j-1]+(a[i-1]!=b[j-1]));}printf("%d\n",d[n&1][m]);}
