#include <math.h>
// p: xyz screen (z larger=closer), n: normals view, c: rgb; two-sided
void ras(int nf,const int*f,const float*p,const float*n,const float*c,int w,int h,float*zb,unsigned char*o){
 for(int t=0;t<nf;t++){const int a=f[3*t],b=f[3*t+1],d=f[3*t+2];const float*A=p+3*a,*B=p+3*b,*C=p+3*d;
  float ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(fabsf(ar)<1e-9)continue;
  int x0=fmaxf(0,floorf(fminf(A[0],fminf(B[0],C[0])))),x1=fminf(w-1,ceilf(fmaxf(A[0],fmaxf(B[0],C[0]))));
  int y0=fmaxf(0,floorf(fminf(A[1],fminf(B[1],C[1])))),y1=fminf(h-1,ceilf(fmaxf(A[1],fmaxf(B[1],C[1]))));
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f,py=y+.5f;
   float u=((B[0]-px)*(C[1]-py)-(B[1]-py)*(C[0]-px))/ar,v=((C[0]-px)*(A[1]-py)-(C[1]-py)*(A[0]-px))/ar,q=1-u-v;
   if(u<-1e-5||v<-1e-5||q<-1e-5)continue;float z=u*A[2]+v*B[2]+q*C[2];if(z<=zb[y*w+x])continue;zb[y*w+x]=z;
   float N[3];float l=0;for(int k=0;k<3;k++){N[k]=u*n[3*a+k]+v*n[3*b+k]+q*n[3*d+k];l+=N[k]*N[k];}l=1/sqrtf(l+1e-12);for(int k=0;k<3;k++)N[k]*=l;
   float in=1;if(N[2]<0){N[0]=-N[0];N[1]=-N[1];N[2]=-N[2];in=.6;}
   float L=.28+.12*N[1]+.62*fmaxf(0,.5*N[0]*-1+.6*N[1]+.62*N[2]);L*=in;
   for(int k=0;k<3;k++){float s=255*powf(fminf(1,L*(u*c[3*a+k]+v*c[3*b+k]+q*c[3*d+k])),.4545);o[3*(y*w+x)+2-k]=s;}}}}
