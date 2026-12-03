#include <stdio.h>
#include <ctype.h>
static char s[200000],t[200000];
int main(){fgets(s,sizeof s,stdin);int n=0;for(char*p=s;*p;p++)if(isalnum((unsigned char)*p))t[n++]=tolower((unsigned char)*p);for(int i=0;i<n/2;i++)if(t[i]!=t[n-1-i]){puts("NO");return 0;}puts("YES");}
