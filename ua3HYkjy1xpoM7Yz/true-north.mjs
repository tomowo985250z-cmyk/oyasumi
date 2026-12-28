import coefficients from './wmm2025-coefficients.mjs';

// WMM2025 spherical harmonics, degree/order 12; east-positive declination.
// WGS84 ellipsoid, heights in km. NOAA official test vectors are checked separately.
const radians=Math.PI/180,matrix=()=>Array.from({length:13},()=>Array(13).fill(0));
const schmidt=matrix();schmidt[0][0]=1;
for(let n=1;n<=12;n++){
  schmidt[n][0]=schmidt[n-1][0]*(2*n-1)/n;
  for(let m=1;m<=n;m++)schmidt[n][m]=schmidt[n][m-1]*Math.sqrt((n-m+1)*(m===1?2:1)/(n+m));
}
export function magneticField(lat,lon,year,height=0){
  if(![lat,lon,year,height].every(Number.isFinite)||Math.abs(lat)>=90||Math.abs(lon)>180||year<2025||year>=2030||height< -1||height>850)return null;
  const phi=lat*radians,lambda=lon*radians,a=6378.137,e2=1-(6356.7523142/a)**2;
  const normal=a/Math.sqrt(1-e2*Math.sin(phi)**2),rho=(normal+height)*Math.cos(phi),z=(normal*(1-e2)+height)*Math.sin(phi),r=Math.hypot(rho,z),ct=z/r,st=rho/r,delta=phi-Math.atan2(z,rho);
  const p=matrix(),dp=matrix();p[0][0]=1;
  let br=0,bt=0,bp=0;
  for(const [n,m,g,h,dg,dh]of coefficients){
    if(n===m){p[n][m]=st*p[n-1][m-1];dp[n][m]=st*dp[n-1][m-1]+ct*p[n-1][m-1];}
    else{
      const k=n===1?0:((n-1)**2-m*m)/((2*n-1)*(2*n-3)),prev=n>1?p[n-2][m]:0,derivative=n>1?dp[n-2][m]:0;
      p[n][m]=ct*p[n-1][m]-k*prev;dp[n][m]=ct*dp[n-1][m]-st*p[n-1][m]-k*derivative;
    }
    const gTime=(g+(year-2025)*dg)*schmidt[n][m],hTime=(h+(year-2025)*dh)*schmidt[n][m],c=Math.cos(m*lambda),s=Math.sin(m*lambda),radial=(6371.2/r)**(n+2),term=gTime*c+hTime*s;
    br+=(n+1)*radial*term*p[n][m];bt-=radial*term*dp[n][m];bp+=m*radial*(gTime*s-hTime*c)*p[n][m]/st;
  }
  const north=-bt*Math.cos(delta)-br*Math.sin(delta),east=bp,down=bt*Math.sin(delta)-br*Math.cos(delta),horizontal=Math.hypot(north,east);
  return {declination:Math.atan2(east,north)/radians,north,east,down,horizontal};
}
export function declinationAt(fix,date=new Date()){
  if(!fix||!Number.isFinite(date.getTime()))return null;
  const year=date.getUTCFullYear(),start=Date.UTC(year,0,1),decimal=year+(date.getTime()-start)/(Date.UTC(year+1,0,1)-start);
  const field=magneticField(fix.lat,fix.lon,decimal,Number.isFinite(fix.altitude)?fix.altitude/1000:0);
  // NOAA blackout zone: magnetic heading is unreliable below 2000 nT horizontal field.
  return field&&field.horizontal>=2000?field.declination*radians:null;
}
export function trueHeading(magnetic,declination){
  return Number.isFinite(magnetic)&&Number.isFinite(declination)?((magnetic+declination)%(2*Math.PI)+2*Math.PI)%(2*Math.PI):null;
}
export const NORTH_CACHE_MAX_AGE=24*60*60*1000;
export function cachedDeclination(cache,now=Date.now(),accuracyLimit=100){
  if(!cache||cache.version!==1||cache.model!=='WMM2025'||![cache.lat,cache.lon,cache.altitude,cache.accuracy,cache.time,cache.evaluatedAt,cache.declination,now].every(Number.isFinite))return null;
  if(cache.accuracy<0||cache.accuracy>accuracyLimit||now<cache.evaluatedAt||now-cache.evaluatedAt>NORTH_CACHE_MAX_AGE||cache.evaluatedAt-cache.time< -5000||cache.evaluatedAt-cache.time>20000)return null;
  const recorded=declinationAt(cache,new Date(cache.evaluatedAt));
  return recorded!==null&&Math.abs(recorded-cache.declination)<1e-9?declinationAt(cache,new Date(now)):null;
}
