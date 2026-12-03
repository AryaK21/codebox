#include <stdio.h>
#include <string.h>
int main(){char s[2048];fgets(s,2048,stdin);s[strcspn(s,"\n")]=0;char*w[1100];int c=0;for(char*t=strtok(s," ");t;t=strtok(0," "))w[c++]=t;for(int i=c-1;i>=0;i--)printf("%s%c",w[i],i?' ':'\n');}
