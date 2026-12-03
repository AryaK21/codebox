#include <stdio.h>
static char s[200000],st[200000];
int main(){scanf("%s",s);int t=0;for(char*p=s;*p;p++){char c=*p;if(c=='('||c=='['||c=='{')st[t++]=c;else{if(!t){puts("NO");return 0;}char o=st[--t];if(!((o=='('&&c==')')||(o=='['&&c==']')||(o=='{'&&c=='}'))){puts("NO");return 0;}}}puts(t?"NO":"YES");}
