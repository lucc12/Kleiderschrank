// XPBD cloth: distance + bend constraints, SDF body (blended grids), capsules, floor, particle self collision
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef float R;
typedef struct{int nx,ny,nz;R lx,ly,lz,h;const R*g0,*g1;R t;R off;}Sdf;
static inline R samp(const R*g,const Sdf*s,R x,R y,R z){
 x=(x-s->lx)/s->h;y=(y-s->ly)/s->h;z=(z-s->lz)/s->h;
 if(x<0||y<0||z<0||x>=s->nx-1||y>=s->ny-1||z>=s->nz-1)return 1;
 int i=x,j=y,k=z;x-=i;y-=j;z-=k;const int a=s->ny*s->nz,b=s->nz;const R*p=g+i*a+j*b+k;
 R c00=p[0]*(1-z)+p[1]*z,c01=p[b]*(1-z)+p[b+1]*z,c10=p[a]*(1-z)+p[a+1]*z,c11=p[a+b]*(1-z)+p[a+b+1]*z;
 return (c00*(1-y)+c01*y)*(1-x)+(c10*(1-y)+c11*y)*x;}
static inline R sd(const Sdf*s,R x,R y,R z){return samp(s->g0,s,x,y,z)*(1-s->t)+samp(s->g1,s,x,y,z)*s->t;}
// P params: 0 frames 1 substeps 2 gx 3 gy 4 gz 5 damp 6 mu 7 floor(flag) 8 floorz 9 thick 10 useself 11 usesdf 12 sdf t0 13 t1 14 maxv 15 windz 16 nPairsMax
int sim(int n,R*x,R*v,const R*w,const R*uv,const int*panel,const R*sdist,const R*off,
 int nc,const int*ci,const R*cr,const R*ca,const R*P,const int*nxyz,const R*lo,const R*g0,const R*g1,int ncap,const R*cap,const R*fext){
 int frames=P[0],ns=P[1];R dt=1.f/60/ns;R th=P[9],cell=th*1.35f;
 Sdf S;if(P[11]>0){S.nx=nxyz[0];S.ny=nxyz[1];S.nz=nxyz[2];S.lx=lo[0];S.ly=lo[1];S.lz=lo[2];S.h=lo[3];S.g0=g0;S.g1=g1;}
 R*p=malloc(3*n*sizeof(R));int H=1<<16;int*head=malloc(H*4),*nxt=malloc(n*4);int cap_p=n*40;int*pr=malloc(cap_p*8);R*pd=malloc(cap_p*4);int np=0;
 R maxv=P[14];
 for(int f=0;f<frames;f++){
  if(P[10]>0){memset(head,255,H*4);np=0;R ic=1/cell;
   #define HS(a,b,c) (((unsigned)(a)*73856093u^(unsigned)(b)*19349663u^(unsigned)(c)*83492791u)&(H-1))
   for(int i=0;i<n;i++){int a=floorf(x[3*i]*ic),b=floorf(x[3*i+1]*ic),c=floorf(x[3*i+2]*ic);
    for(int da=-1;da<=1;da++)for(int db=-1;db<=1;db++)for(int dc=-1;dc<=1;dc++){int h=HS(a+da,b+db,c+dc);
     for(int j=head[h];j>=0;j=nxt[j]){if((int)floorf(x[3*j]*ic)!=a+da||(int)floorf(x[3*j+1]*ic)!=b+db||(int)floorf(x[3*j+2]*ic)!=c+dc)continue;
      R d0=x[3*i]-x[3*j],d1=x[3*i+1]-x[3*j+1],d2=x[3*i+2]-x[3*j+2];R d=d0*d0+d1*d1+d2*d2;if(d>cell*cell)continue;
      R m=th;if(panel[i]==panel[j]){R a0=uv[2*i]-uv[2*j],a1=uv[2*i+1]-uv[2*j+1];R q=sqrtf(a0*a0+a1*a1)*.95f;if(q<m)m=q;}else{R q=(sdist[i]+sdist[j])*.8f;if(q<m)m=q;}
      if(m<th*.45f)continue;if(np<cap_p){pr[2*np]=i;pr[2*np+1]=j;pd[np++]=m;}}}
    int h=HS(a,b,c);nxt[i]=head[h];head[h]=i;}}
  if(P[11]>0)S.t=P[12]+(P[13]-P[12])*(f+1)/frames;
  for(int s=0;s<ns;s++){
   for(int i=0;i<n;i++){R*V=v+3*i;if(w[i]==0){V[0]=V[1]=V[2]=0;}else{
     V[0]+=dt*(P[2]+(fext?fext[3*i]:0));V[1]+=dt*(P[3]+(fext?fext[3*i+1]:0));V[2]+=dt*(P[4]+(fext?fext[3*i+2]:0));
     R k=1-P[5]*dt;V[0]*=k;V[1]*=k;V[2]*=k;R l=sqrtf(V[0]*V[0]+V[1]*V[1]+V[2]*V[2]);if(l>maxv){l=maxv/l;V[0]*=l;V[1]*=l;V[2]*=l;}}
     for(int k=0;k<3;k++){p[3*i+k]=x[3*i+k];x[3*i+k]+=dt*V[k];}}
   R idt2=1/(dt*dt);
   int rev=s&1;
   for(int q=0;q<nc;q++){int c=rev?nc-1-q:q;int i=ci[2*c],j=ci[2*c+1];R W=w[i]+w[j];if(W==0)continue;R*a=x+3*i,*b=x+3*j;
    R d0=a[0]-b[0],d1=a[1]-b[1],d2=a[2]-b[2];R l=sqrtf(d0*d0+d1*d1+d2*d2);if(l<1e-7f)continue;
    R C=l-cr[c];R al=ca[c];if(al<0){al=-al;if(C>0)continue;}R lam=-C/(W+al*idt2)/l;d0*=lam;d1*=lam;d2*=lam;
    a[0]+=w[i]*d0;a[1]+=w[i]*d1;a[2]+=w[i]*d2;b[0]-=w[j]*d0;b[1]-=w[j]*d1;b[2]-=w[j]*d2;}
   for(int q=0;q<np;q++){int i=pr[2*q],j=pr[2*q+1];R*a=x+3*i,*b=x+3*j;R d0=a[0]-b[0],d1=a[1]-b[1],d2=a[2]-b[2];R m=pd[q],l=d0*d0+d1*d1+d2*d2;if(l>=m*m||l<1e-14f)continue;
    l=sqrtf(l);R W=w[i]+w[j];if(W==0)continue;R k=(m-l)/l/W*.9f;a[0]+=w[i]*k*d0;a[1]+=w[i]*k*d1;a[2]+=w[i]*k*d2;b[0]-=w[j]*k*d0;b[1]-=w[j]*k*d1;b[2]-=w[j]*k*d2;
    // friction
    R fr=.25f;for(int e=0;e<3;e++){R vi=a[e]-p[3*i+e],vj=b[e]-p[3*j+e],av=.5f*(vi+vj);if(w[i]>0)a[e]+=fr*.5f*(av-vi);if(w[j]>0)b[e]+=fr*.5f*(av-vj);}}
   for(int i=0;i<n;i++){if(w[i]==0)continue;R*a=x+3*i;R N[3],pen=0;
    #define FR(mu) {R t[3];R dn=0;for(int e=0;e<3;e++){t[e]=a[e]-p[3*i+e];dn+=t[e]*N[e];}R tl=0;for(int e=0;e<3;e++){t[e]-=dn*N[e];tl+=t[e]*t[e];}tl=sqrtf(tl);if(tl>1e-9f){R k=(mu)*pen/tl;if(k>1)k=1;for(int e=0;e<3;e++)a[e]-=k*t[e];}}
    if(P[11]>0){R d=sd(&S,a[0],a[1],a[2])-off[i];if(d<0){R e=S.h*.5f;N[0]=sd(&S,a[0]+e,a[1],a[2])-sd(&S,a[0]-e,a[1],a[2]);N[1]=sd(&S,a[0],a[1]+e,a[2])-sd(&S,a[0],a[1]-e,a[2]);N[2]=sd(&S,a[0],a[1],a[2]+e)-sd(&S,a[0],a[1],a[2]-e);
      R l=sqrtf(N[0]*N[0]+N[1]*N[1]+N[2]*N[2])+1e-9f;for(int k=0;k<3;k++)N[k]/=l;pen=-d;if(pen>.004f)pen=.004f;for(int k=0;k<3;k++)a[k]+=pen*N[k];FR(P[6])}}
    for(int c=0;c<ncap;c++){const R*K=cap+8*c;R b[3],u=0,L=0;for(int k=0;k<3;k++){b[k]=K[3+k]-K[k];u+=(a[k]-K[k])*b[k];L+=b[k]*b[k];}u/=L;u=u<0?0:u>1?1:u;
      R r=K[6]+(K[7]-K[6])*u+off[i],l=0;for(int k=0;k<3;k++){N[k]=a[k]-K[k]-u*b[k];l+=N[k]*N[k];}if(l<r*r){l=sqrtf(l)+1e-9f;for(int k=0;k<3;k++)N[k]/=l;pen=r-l;for(int k=0;k<3;k++)a[k]+=pen*N[k];FR(P[6])}}
    if(P[7]>0){R fz=P[8]+off[i];if(a[2]<fz){pen=fz-a[2];a[2]=fz;N[0]=N[1]=0;N[2]=1;FR(P[6])}}}
   for(int i=0;i<3*n;i++)v[i]=(x[i]-p[i])/dt;
  }}
 free(p);free(head);free(nxt);free(pr);free(pd);return np;}
