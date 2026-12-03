#include <stdio.h>
static int a[200005],t[200005];
long long ms(int l,int r){if(r-l<2)return 0;int m=(l+r)/2;long long c=ms(l,m)+ms(m,r);int i=l,j=m,k=l;while(i<m||j<r){if(j>=r||(i<m&&a[i]<=a[j]))t[k++]=a[i++];else{c+=m-i;t[k++]=a[j++];}}for(k=l;k<r;k++)a[k]=t[k];return c;}
int main(){int n;scanf("%d",&n);for(int i=0;i<n;i++)scanf("%d",&a[i]);printf("%lld\n",ms(0,n));}
