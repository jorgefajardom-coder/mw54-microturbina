import{B as io,Ba as Ro,Ea as Se,F as co,G as lo,Ga as We,Ha as wo,I as uo,Ia as To,Ma as Ft,Oa as xo,Pa as fe,Q as Bt,Qa as Ho,Sa as bo,Ta as wt,U as H,V as ho,W as he,Wa as ft,X as d,Za as pe,aa as fo,da as He,e as Te,f as ao,fa as it,h as ro,ha as po,ja as qt,jb as So,ka as Eo,la as $e,ma as Q,na as Jt,oa as mo,pa as be,sa as Mo,ta as vo,tb as zo,ua as Vt,v as xe,va as go,w as so,wa as yo}from"./chunk-5FCEOBAF.js";var Ee=class r extends Q{constructor(){let s=r.SkyShader,i=new be({name:s.name,uniforms:mo.clone(s.uniforms),vertexShader:s.vertexShader,fragmentShader:s.fragmentShader,side:Te,depthWrite:!1});super(new Jt(1,1,1),i),this.isSky=!0}};Ee.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new d},up:{value:new d(0,1,0)}},vertexShader:`
		uniform vec3 sunPosition;
		uniform float rayleigh;
		uniform float turbidity;
		uniform float mieCoefficient;
		uniform vec3 up;

		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		// constants for atmospheric scattering
		const float e = 2.71828182845904523536028747135266249775724709369995957;
		const float pi = 3.141592653589793238462643383279502884197169;

		// wavelength of used primaries, according to preetham
		const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
		// this pre-calculation replaces older TotalRayleigh(vec3 lambda) function:
		// (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
		const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

		// mie stuff
		// K coefficient for the primaries
		const float v = 4.0;
		const vec3 K = vec3( 0.686, 0.678, 0.666 );
		// MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
		const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

		// earth shadow hack
		// cutoffAngle = pi / 1.95;
		const float cutoffAngle = 1.6110731556870734;
		const float steepness = 1.5;
		const float EE = 1000.0;

		float sunIntensity( float zenithAngleCos ) {
			zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
			return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
		}

		vec3 totalMie( float T ) {
			float c = ( 0.2 * T ) * 10E-18;
			return 0.434 * c * MieConst;
		}

		void main() {

			vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
			vWorldPosition = worldPosition.xyz;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			gl_Position.z = gl_Position.w; // set z to camera.far

			vSunDirection = normalize( sunPosition );

			vSunE = sunIntensity( dot( vSunDirection, up ) );

			vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

			float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

			// extinction (absorption + out scattering)
			// rayleigh coefficients
			vBetaR = totalRayleigh * rayleighCoefficient;

			// mie coefficients
			vBetaM = totalMie( turbidity ) * mieCoefficient;

		}`,fragmentShader:`
		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		uniform float mieDirectionalG;
		uniform vec3 up;

		// constants for atmospheric scattering
		const float pi = 3.141592653589793238462643383279502884197169;

		const float n = 1.0003; // refractive index of air
		const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

		// optical length at zenith for molecules
		const float rayleighZenithLength = 8.4E3;
		const float mieZenithLength = 1.25E3;
		// 66 arc seconds -> degrees, and the cosine of that
		const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

		// 3.0 / ( 16.0 * pi )
		const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
		// 1.0 / ( 4.0 * pi )
		const float ONE_OVER_FOURPI = 0.07957747154594767;

		float rayleighPhase( float cosTheta ) {
			return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
		}

		float hgPhase( float cosTheta, float g ) {
			float g2 = pow( g, 2.0 );
			float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
			return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
		}

		void main() {

			vec3 direction = normalize( vWorldPosition - cameraPosition );

			// optical length
			// cutoff angle at 90 to avoid singularity in next formula.
			float zenithAngle = acos( max( 0.0, dot( up, direction ) ) );
			float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
			float sR = rayleighZenithLength * inverse;
			float sM = mieZenithLength * inverse;

			// combined extinction factor
			vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

			// in scattering
			float cosTheta = dot( direction, vSunDirection );

			float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
			vec3 betaRTheta = vBetaR * rPhase;

			float mPhase = hgPhase( cosTheta, mieDirectionalG );
			vec3 betaMTheta = vBetaM * mPhase;

			vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
			Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );

			// nightsky
			float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
			float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
			vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
			vec3 L0 = vec3( 0.1 ) * Fex;

			// composition + solar disc
			float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
			L0 += ( vSunE * 19000.0 * Fex ) * sundisk;

			vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

			vec3 retColor = pow( texColor, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );

			gl_FragColor = vec4( retColor, 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};var{smoothstep:Tt,clamp:Co}=H,me=12e3,te={x:120,z:60,rx:750,rz:600},et={x:-480,z:680,r:170},ee=(r,s)=>{let i=Math.sin(r*127.1+s*311.7)*43758.5453;return i-Math.floor(i)};function ko(r,s){let i=Math.floor(r),e=Math.floor(s),l=r-i,n=s-e;l=l*l*(3-2*l),n=n*n*(3-2*n);let c=ee(i,e),p=ee(i+1,e),f=ee(i,e+1),g=ee(i+1,e+1);return c+(p-c)*l+(f-c)*n+(c-p-f+g)*l*n}function ze(r,s,i=5){let e=0,l=.5;for(let n=0;n<i;n++)e+=l*ko(r,s),r*=2.03,s*=2.03,l*=.5;return e}var Go=(r,s)=>{let i=0,e=.5;for(let l=0;l<5;l++)i+=e*(1-Math.abs(ko(r,s)*2-1))**2,r*=2.1,s*=2.1,e*=.5;return i},je=(r,s)=>Math.hypot((r-te.x)/te.rx,(s-te.z)/te.rz);function Vo(r,s){let i=je(r,s),e=Math.max(Tt(Math.abs(s),70,140),Tt(Math.abs(r-120),260,340)),l=(ze(r/260,s/260,3)-.5)*3*e;return l+=Tt(i,1,1.7)*(ze(r/520+7,s/520+3)*110-15),l+=Tt(i,2.1,3.4)*Go(r/1400,s/1400)*520,l}function Bo(r,s){let i=(r-et.x)**2+(s-et.z)**2;return Vo(r,s)-26*Math.exp(-i/(et.r*et.r))}function Fo({lite:r,scale:s=1,vscale:i=s}){let e=s,l=i,n=Math.min(s,2.5),c=Math.min(s,1.6),p=new Vt,f=r?160:240,g=new wt(me,me,f,f);g.rotateX(-Math.PI/2);let v=g.attributes.position,h=new Float32Array((f+1)*(f+1));for(let a=0;a<v.count;a++){let R=Bo(v.getX(a),v.getZ(a));v.setY(a,R),h[a]=R}g.computeVertexNormals();let D=Vo(et.x,et.z)-7,u=[[.64,.58,.34],[.25,.37,.16],[.42,.33,.22],[.44,.56,.27],[.55,.52,.3]],m=new Float32Array(v.count*3),w=new it,T=new it(.22,.37,.13),V=new it(.32,.46,.17),A=new it(.42,.39,.35),E=new it(.92,.94,.96),z=new it(.62,.57,.44),F=g.attributes.normal;for(let a=0;a<v.count;a++){let R=v.getX(a),U=v.getZ(a),L=v.getY(a);w.copy(T).lerp(V,ze(R/90,U/90,3));let P=je(R,U),X=ee(Math.floor(R/160)+.5,Math.floor(U/160)+.5);P<1.5&&X<.55*(1-Tt(P,1,1.5))&&Math.abs(U)>80&&w.setRGB(...u[Math.floor(ee(Math.floor(R/160),Math.floor(U/160)+9)*u.length)]),Math.abs(U)<70&&Math.abs(R-120)<300&&w.lerp(new it(.4,.53,.26),.6);let k=1-F.getY(a);w.lerp(A,Tt(k,.12,.3)),w.lerp(E,Tt(L,300,380)*(1-Tt(k,.3,.5))),L<D+1.5&&Math.hypot(R-et.x,U-et.z)<et.r*1.8&&w.lerp(z,.7),m.set([w.r,w.g,w.b],a*3)}g.setAttribute("color",new qt(m,3));let y=document.createElement("canvas");y.width=y.height=256;let C=y.getContext("2d");C.fillStyle="#d8d8d8",C.fillRect(0,0,256,256);for(let a=0;a<9e3;a++){let R=150+Math.random()*105;C.fillStyle=`rgb(${R},${R},${R})`,C.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*2,1+Math.random()*3)}let O=new Ft(y);O.wrapS=O.wrapT=xe,O.colorSpace=Bt,O.anisotropy=r?2:8;let J=g.attributes.uv;for(let a=0;a<J.count;a++)J.setXY(a,v.getX(a)/24,v.getZ(a)/24);let at=new Q(g,new pe({vertexColors:!0,map:O}));at.scale.set(e,l,e),at.receiveShadow=!0,p.add(at);let ct=new Q(new xo(et.r*2.2,48),new ft({color:2902622,roughness:.08,metalness:.2,transparent:!0,opacity:.88}));ct.rotation.x=-Math.PI/2,ct.position.set(et.x*e,D*l,et.z*e),ct.scale.set(e,e,1),p.add(ct);let vt=me/f;function xt(a,R){return l*ot(a/e,R/e)}function ot(a,R){let U=Co((a+me/2)/vt,0,f-1e-6),L=Co((R+me/2)/vt,0,f-1e-6),P=Math.floor(U),X=Math.floor(L),k=U-P,ut=L-X,zt=h[X*(f+1)+P],Qt=h[X*(f+1)+P+1],Ct=h[(X+1)*(f+1)+P],Zt=h[(X+1)*(f+1)+P+1];return k+ut<1?zt+(Qt-zt)*k+(Ct-zt)*ut:Zt+(Ct-Zt)*(1-k)+(Qt-Zt)*(1-ut)}let B=25*e,gt=new Map,nt=[],yt=(a,R)=>`${Math.floor(a/B)},${Math.floor(R/B)}`;function Dt(a){let R=yt(a.x,a.z);gt.has(R)||gt.set(R,[]),gt.get(R).push(a)}function Pt(a){for(let L of nt)if(a.x>L.x0&&a.x<L.x1&&a.z>L.z0&&a.z<L.z1&&a.y<L.top)return L.name;let R=Math.floor(a.x/B),U=Math.floor(a.z/B);for(let L=-1;L<=1;L++)for(let P=-1;P<=1;P++){let X=gt.get(`${R+L},${U+P}`);if(X){for(let k of X)if(a.y>k.y0&&a.y<k.top&&(a.x-k.x)**2+(a.z-k.z)**2<k.r*k.r)return k.name}}return null}let At=new pe({color:7171176}),Rt=(a,R,U,L)=>{let P=new Q(new wt(a*(a>200?e:n),R*n),At);P.rotation.x=-Math.PI/2,P.position.set(U*e,.02,L*n),P.receiveShadow=!0,p.add(P)};Rt(300,7,120,-28),Rt(8,22,20,-14),Rt(8,22,220,-14),Rt(110,34,120,-56);let It=new ft({color:9080724,roughness:.6,metalness:.3}),$t=new ft({color:5988455,roughness:.5,metalness:.4});for(let a of[90,150]){let R=new Q(new Jt(26*n,6*n,18*n),It);R.position.set(a*e,3*n,-84*n);let U=new Q(new fe(9*n,9*n,26*n,20,1,!1,0,Math.PI),$t);U.rotation.z=Math.PI/2,U.position.set(a*e,6*n,-84*n),U.scale.set(.45,1,1),R.castShadow=U.castShadow=!0,nt.push({name:"un hangar",x0:a*e-13*n,x1:a*e+13*n,z0:-93*n,z1:-75*n,top:10*n}),p.add(R,U)}let Ht=new Q(new fe(.06,.08,6,6),new ft({color:14540253}));Ht.position.set(60*e,3*n,-22*n),Ht.scale.setScalar(n),Dt({name:"el m\xE1stil de la manga",x:60*e,z:-22*n,y0:0,top:6.2*n,r:.2*n}),p.add(Ht);let dt=new Vt;dt.position.set(60*e,5.9*n,-22*n),dt.scale.setScalar(n);let M=new fe(.35,.16,2.6,12,5,!0);M.rotateZ(-Math.PI/2),M.translate(1.3,0,0);let I=[],rt=M.attributes.position;for(let a=0;a<rt.count;a++){let R=Math.floor(rt.getX(a)/.52)%2;I.push(...R?[.95,.95,.95]:[1,.45,.12])}M.setAttribute("color",new Eo(I,3));let lt=new Q(M,new ft({vertexColors:!0,side:ao,roughness:.8}));dt.add(lt),p.add(dt);let bt=0;function Ut(a,R=1/60){let U=Math.hypot(a.x,a.z);bt+=R,dt.rotation.y=Math.atan2(-a.z,a.x)+Math.sin(bt*3.1)*.05,dt.rotation.z=-(1-Tt(U,.5,7))*1.2+Math.sin(bt*4.3)*.03}let St=r?700:2200,oe=new fe(.25,.4,3,5);oe.translate(0,1.5,0);let ne=new Ho(2.4,8,7);ne.translate(0,6.5,0);let ae=new bo(3,0);ae.translate(0,5,0);let re=new pe({flatShading:!0}),se=new Se(oe,new pe({color:4863526}),St),Z=new Se(ne,re,St),Wt=new Se(ae,re,St),jt=new He,t=new he,st=new d,ie=new d,Ot=0,pt=0,_t=0,ve=0,Kt=new it;for(;Ot<St&&ve++<St*40;){let a=te.x+(Math.random()*2-1)*3e3,R=te.z+(Math.random()*2-1)*2600,U=je(a,R);if(Math.abs(R)<110&&Math.abs(a-120)<360||Math.hypot(a-et.x,R-et.z)<et.r*1.1||ze(a/400+31,R/400+17,3)<(U<1?.56:.44)&&Math.random()>.04)continue;let P=ot(a,R);if(P>330||P<D+1)continue;let X=P*l,k=P>60||U>1.2&&Math.random()<.7,ut=(.7+Math.random()*.8)*c,zt=ut*(.9+Math.random()*.4);t.setFromAxisAngle(new d(0,1,0),Math.random()*Math.PI*2),jt.compose(ie.set(a*e,X-.3,R*e),t,st.set(ut,zt,ut)),Dt({name:"un \xE1rbol",x:a*e,z:R*e,y0:X-.3,top:X-.3+(k?10.5:8)*zt,r:(k?1.5:2.3)*ut}),se.setMatrixAt(Ot++,jt),Kt.setHSL(k?.3+Math.random()*.04:.22+Math.random()*.08,.45,k?.16+Math.random()*.06:.22+Math.random()*.08),k?(Z.setMatrixAt(pt,jt),Z.setColorAt(pt++,Kt)):(Wt.setMatrixAt(_t,jt),Wt.setColorAt(_t++,Kt))}se.count=Ot,Z.count=pt,Wt.count=_t;for(let a of[se,Z,Wt])a.castShadow=!r,a.instanceMatrix.needsUpdate=!0,a.instanceColor&&(a.instanceColor.needsUpdate=!0),p.add(a);return{group:p,heightAt:xt,setWind:Ut,hit:Pt,scale:e,side:n}}var qo=1.225,Ce=9.81,Do={m:7.2,S:.34,b:1.34,c:.28,I:new d(.28,.85,.62)},$o={a:4.6,z:0,flap:.55,de:.35,stall:H.degToRad(15)},Wo={z:.028,k:.065,flap:.05,gear:.018},jo={z:0,a:-.9,q:-14,de:-1.15,flap:-.06},Oo={b:-.08,p:-.48,da:.2,r:.08},_o={b:.13,r:-.18,dr:-.09},Ko=[{p:new d(.6,-.18,0),steer:!0},{p:new d(-.04,-.18,.238)},{p:new d(-.04,-.18,-.238)}],Qo=[[.78,0,0],[-.8,.05,0],[-.68,.32,0],[-.12,.02,.67],[-.12,.02,-.67],[.2,.1,0]].map(r=>new d(...r)),Zo=[[.5,-.06,0],[-.3,-.06,0],[-.04,-.07,.24],[-.04,-.07,-.24]].map(r=>({p:new d(...r)})),Xo={AC:Do,CL:$o,CD:Wo,CM:jo,CR:Oo,CN:_o,WHEELS:Ko,SKIN:Qo,BELLY:Zo,world:1,size:1,vref:22,ground:.185,eye:[.486,.09],tips:[new d(-.12,.02,.67),new d(-.12,.02,-.67)]};function sn({model:r,parts:s,S:i,m:e,AR:l,e:n,cd0:c,vref:p,eye:f,canopy:g=[],thrust:v,hud:h,world:D=10,flapDeg:u,autoFlap:m=!1}){let w=Math.sqrt(l*i),T=i/w;r.updateMatrixWorld(!0);let V=r.matrixWorld.clone().invert(),A=M=>new fo().setFromObject(M).applyMatrix4(V),E=A(r),z=E.max.x-E.min.x,y=s.filter(M=>/tren|gear|rueda|wheel/i.test(M.data.part+" "+(M.data.label??""))).map(M=>A(M.obj)).filter(M=>isFinite(M.min.y)).map(M=>({p:new d((M.min.x+M.max.x)/2,M.min.y,(M.min.z+M.max.z)/2)}));if(y.length<3){let M=E.min.y;y=[{p:new d(E.min.x+.78*z,M,0)},{p:new d(E.min.x+.38*z,M,.12*w)},{p:new d(E.min.x+.38*z,M,-.12*w)}]}y.sort((M,I)=>I.p.x-M.p.x),y[0].steer=!0;let C=y.slice(1).reduce((M,I)=>M+I.p.x,0)/(y.length-1),O=new d(C+.1*(y[0].p.x-C),(E.min.y+E.max.y)/2,0);for(let M of y)M.p.sub(O);let J=Math.min(...y.map(M=>M.p.y)),at=-J+.02,ct=new d,vt=new d,xt=-1/0,ot=1/0,B=new d;r.traverse(M=>{if(!M.isMesh)return;let I=M.geometry.attributes.position,rt=V.clone().multiply(M.matrixWorld);for(let lt=0;lt<I.count;lt+=7)B.fromBufferAttribute(I,lt).applyMatrix4(rt),B.z>xt&&(xt=B.z,ct.copy(B)),B.z<ot&&(ot=B.z,vt.copy(B))});let gt=new Set;for(let M of g)M.traverse(I=>gt.add(I));let nt=-1/0;r.traverse(M=>{if(!M.isMesh||gt.has(M))return;let I=M.geometry.attributes.position,rt=V.clone().multiply(M.matrixWorld);for(let lt=0;lt<I.count;lt+=3)B.fromBufferAttribute(I,lt).applyMatrix4(rt),Math.abs(B.x-f[0])<.4&&Math.abs(B.z)<.35&&B.y>nt&&(nt=B.y)});let yt=Math.max(f[1],nt+.15);ct.sub(O),vt.sub(O),E.min.sub(O),E.max.sub(O);let Dt=[new d(E.max.x,(E.min.y+E.max.y)/2-.1*(E.max.y-E.min.y),0),new d(E.min.x,J+.35*(E.max.y-J),0),new d(E.min.x+.1*z,E.max.y,0),ct.clone(),vt.clone()],Pt=[[.75,0],[.3,0],[.45,.25],[.45,-.25]].map(([M,I])=>({p:new d(E.min.x+M*z,J+.15*(E.max.y-J),I*w*.5)})),At=2*Math.PI*l/(2+Math.sqrt(l*l+4)),Rt=H.degToRad(l<3?24:16),It=Math.sqrt(2*e*9.81/(1.225*i*(At*Rt+.35*.4))),$t=(y[0].p.x-y[1].p.x)*.1,Ht=2.5*e*9.81*$t/(.5*1.225*p*p*i*T*H.degToRad(16)),dt=(M,I)=>{let rt=H.clamp((M-2*It)/(.6*It),0,1);return .5*I*(1-rt*rt*(3-2*rt))};return{AC:{m:e,S:i,b:w,c:T,I:new d(e*(.22*w)**2,e*(.32*z)**2,e*(.3*z)**2)},CL:{a:At,z:.02,flap:.35,de:.3,stall:Rt},CD:{z:c,k:1/(Math.PI*n*l),flap:.04,gear:.015},CM:{z:0,a:-.55,q:-10,de:-Math.max(.8,Ht),flap:-.04},CR:{b:-.06,p:-.4,da:.12,r:.06},CN:{b:.1,r:-.15,dr:-.07},WHEELS:y,SKIN:Dt,BELLY:Pt,world:D,size:z/1.6,vref:p,ground:at,eye:[f[0]-O.x,yt-O.y],canopy:g,tips:[ct,vt],thrust:v,hud:h,cg:O,flapDeg:u,autoFlap:m?dt:null}}function cn({scene:r,renderer:s,camera:i,model:e,op:l,motor:n,lite:c,setGear:p,setSurfaces:f,gearState:g,pad:v,airframe:h=Xo,envSize:D=128}){let{AC:u,CL:m,CD:w,CM:T,CR:V,CN:A,WHEELS:E,SKIN:z,BELLY:F}=h,y=h.world,C=h.size,O=h.vref,J=O/22,at=u.m/7.2,ct=Math.min(...E.map(o=>o.p.x)),vt=Math.min(...E.map(o=>o.p.y)),xt=H.degToRad(20);for(let o of z)o.x<ct-.05*C&&(xt=Math.min(xt,Math.atan2(o.y-vt,ct-o.x)));let ot=new Vt;ot.visible=!1,r.add(ot);let B=null;function gt(){B=Fo({lite:c,scale:y,vscale:y>1?3:1}),ot.add(B.group);let o=document.createElement("canvas");o.width=256,o.height=4096;let x=o.getContext("2d");x.fillStyle="#2b2c2e",x.fillRect(0,0,256,4096);for(let q=0;q<4e3;q++)x.fillStyle=`rgba(255,255,255,${Math.random()*.04})`,x.fillRect(Math.random()*256,Math.random()*4096,2,2);x.fillStyle="#e8e6e0";for(let q=300;q<3800;q+=160)x.fillRect(124,q,8,80);x.fillRect(8,0,6,4096),x.fillRect(242,0,6,4096);for(let q=0;q<8;q++)x.fillRect(24+q*26,60,14,160),x.fillRect(24+q*26,3876,14,160);let S=new Ft(o);S.colorSpace=Bt,S.anisotropy=c?2:8;let b=new Q(new wt(14*B.side*(y>1?1.3:1),320*y),new ft({map:S,roughness:.85}));return b.rotation.x=-Math.PI/2,b.rotation.z=Math.PI/2,b.position.set(120*y,.03,0),b.receiveShadow=!0,ot.add(b),B}let nt=()=>B??gt(),yt=new Ee;yt.scale.setScalar(1e4);let Dt=new d().setFromSphericalCoords(1,H.degToRad(60),H.degToRad(160));Object.assign(yt.material.uniforms.sunPosition.value,Dt),yt.material.uniforms.turbidity.value=4,yt.material.uniforms.rayleigh.value=1.4;let Pt=new yo;Pt.add(yt);let At=null;function Rt(){let o=new vo(c?256:512,{type:lo});return new Mo(1,2e4,o).update(s,Pt),o.texture}let It=null,$t=null,Ht=null,dt=1,M=new Vt;ot.add(M);let I=70,rt=h.tips,lt=rt.map(()=>{let o=new $e;o.setAttribute("position",new qt(new Float32Array(I*3),3)),o.setAttribute("color",new qt(new Float32Array(I*4),4));let x=new wo(o,new We({vertexColors:!0,transparent:!0,depthWrite:!1}));return x.frustumCulled=!1,M.add(x),{geo:o,n:0}}),bt=c?70:160,Ut=new $e,St=new Float32Array(bt*6),oe=new Float32Array(bt*8);Ut.setAttribute("position",new qt(St,3)),Ut.setAttribute("color",new qt(oe,4));let ne=new To(Ut,new We({vertexColors:!0,transparent:!0,depthWrite:!1}));ne.frustumCulled=!1,M.add(ne);let ae=Array.from({length:bt},()=>({p:new d,seed:Math.random()}));function re(o,x){let S=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0).applyQuaternion(t.q),b=new d(0,1,0).cross(S).normalize(),q=S.clone().cross(b).normalize(),Et=(.5+Math.random()*2.2)*C,Y=Math.random()*Math.PI*2;o.p.copy(t.p).addScaledVector(S,(x?6+Math.random()*10:(Math.random()-.3)*16)*C).addScaledVector(b,Math.cos(Y)*Et).addScaledVector(q,Math.sin(Y)*Et*.7)}function se(o,x){let S=H.smoothstep(x.V,6*J,30*J),b=x.onGround?0:S*H.clamp(.25+x.alpha*5,0,1);rt.forEach((Y,W)=>{let _=lt[W],N=_.geo.attributes.position.array,G=_.geo.attributes.color.array;N.copyWithin(3,0,(I-1)*3),G.copyWithin(4,0,(I-1)*4);let tt=Y.clone().applyQuaternion(t.q).add(t.p);N.set([tt.x,tt.y,tt.z],0),G.set([1,1,1,b*.75],0),_.n=Math.min(I,_.n+1);for(let K=0;K<I;K++)G[K*4+3]*=K===0?1:.985;for(let K=0;K<I;K++){let Xt=K*3;N[Xt]+=Z.x*o,N[Xt+1]+=(Z.y-.15)*o,N[Xt+2]+=Z.z*o}if(_.n<I)for(let K=_.n;K<I;K++)N.copyWithin(K*3,(_.n-1)*3,_.n*3),G[K*4+3]=0;_.geo.attributes.position.needsUpdate=_.geo.attributes.color.needsUpdate=!0});let q=Z.clone().sub(t.v),Et=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0);for(let Y=0;Y<bt;Y++){let W=ae[Y];W.p.addScaledVector(Z,o);let _=W.p.clone().sub(t.p);(_.dot(Et)<-10*C||_.length()>20*C)&&re(W,!0);let N=1-H.smoothstep(W.p.distanceTo(t.p),1.5*C,9*C),G=S*N*(.25+.35*W.seed),tt=W.p.clone().addScaledVector(q,-.05);St.set([W.p.x,W.p.y,W.p.z,tt.x,tt.y,tt.z],Y*6),oe.set([.9,.95,1,G,.9,.95,1,0],Y*8)}Ut.attributes.position.needsUpdate=Ut.attributes.color.needsUpdate=!0}let Z=new d,Wt=new d(-1.6,0,.2);function jt(o,x){let S=.6+.4*Math.sin(o*.37)*Math.sin(o*.11+1.3),b=H.clamp(x/25,.1,1)*.55;Z.copy(Wt).multiplyScalar(S),Z.x+=b*(Math.sin(o*1.7)+.5*Math.sin(o*4.3+2)),Z.y+=b*.6*(Math.sin(o*2.1+.7)+.5*Math.sin(o*5.9)),Z.z+=b*(Math.sin(o*1.3+4)+.5*Math.sin(o*3.7+1))}let t={p:new d,v:new d,q:new he,w:new d,throttle:0,roll:0,pitch:0,yaw:0,flap:.5,brake:0,gearUp:!1,crashed:!1,cam:"chase",t:0,assist:!0},st=new Set,ie={pos:e.position.clone(),quat:e.quaternion.clone()};function Ot(){t.p.set(y>1?-34*y:0,h.ground,0),t.v.set(0,0,0),t.q.identity(),t.w.set(0,0,0),t.throttle=0,t.flap=.5,t.gearUp=!1,t.onGround=!0,t.hold=0,t.bankHold=0,t.trim=0,t.crashed=!1,t.crashWhy="",g.target=0;for(let o of lt)o.n=0;for(let o of ae)re(o,!1)}let pt={gear(){!t.onGround&&t.p.y>h.ground+1.3*Math.max(1,y*.4)&&(t.gearUp=!t.gearUp,g.target=t.gearUp?1:0)},flap(){h.autoFlap||(t.flap=t.flap>.6?0:t.flap+.5)},cam(){t.cam=t.cam==="chase"?"cockpit":"chase"},reset:Ot,engine(){n.on=!n.on},assist(){t.assist=!t.assist}},_t=o=>x=>{let S=x.key.toLowerCase();o&&!x.repeat&&(S==="g"&&pt.gear(),S==="f"&&pt.flap(),S==="c"&&pt.cam(),S==="r"&&pt.reset(),S==="e"&&pt.engine(),S==="t"&&pt.assist()),["w","s","a","d","q","e","shift","control","b","arrowup","arrowdown"," "].includes(S)&&x.preventDefault(),o?st.add(S):st.delete(S)},ve=_t(!0),Kt=_t(!1),a=null,R=()=>!!(v!=null&&v.touch),U=new d;function L(o){t.crashed||(t.crashed=!0,t.crashWhy=o,t.v.set(0,0,0),t.w.set(0,0,0))}let P=new d;function X(o){let x=($,j)=>(st.has($)?1:0)-(st.has(j)?1:0),S=$=>Math.max(-1,Math.min(1,$)),b=a;t.pitch+=(S(x("s","w")+((b==null?void 0:b.pitch)??0))-t.pitch)*Math.min(1,o*6),t.roll+=(S(x("d","a")+((b==null?void 0:b.roll)??0))-t.roll)*Math.min(1,o*7);let q=S(x("z","x")+((b==null?void 0:b.yaw)??0)),Et=new d(1,0,0).applyQuaternion(t.q),Y=Math.atan2(Et.z,Et.x),W=t.v.length();if(!t.onGround||Math.abs(q)>.02||W<1||W>25*J)t.hold=Y;else if(t.assist){let $=H.clamp(10*J/W,.4,1);q=H.clamp(Math.atan2(Math.sin(Y-t.hold),Math.cos(Y-t.hold))*6+t.w.y*.4,-$,$)}t.yaw+=(q-t.yaw)*Math.min(1,o*5),(st.has("shift")||st.has("arrowup"))&&(t.throttle=Math.min(1,t.throttle+o*.5)),(st.has("control")||st.has("arrowdown"))&&(t.throttle=Math.max(0,t.throttle-o*.5)),(b==null?void 0:b.throttle)!=null&&(t.throttle=b.throttle),b!=null&&b.throttleRate&&(t.throttle=Math.min(1,Math.max(0,t.throttle+b.throttleRate*o*.6))),t.brake=st.has("b")||st.has(" ")?1:0,n.target=t.throttle;let _=new He().makeRotationFromQuaternion(t.q),N=_.clone().transpose();t.t+=o,jt(t.t,t.p.y),P.copy(t.v).sub(Z).applyMatrix4(N);let G=Math.max(.01,P.length()),tt=Math.atan2(-P.y,P.x),K=Math.asin(H.clamp(P.z/G,-1,1)),Xt=qo*Math.pow(Math.max(.05,1-22558e-9*Math.max(0,t.p.y)),4.2559),kt=.5*Xt*G*G,Xe=h.thrust?h.thrust({V:G,h:t.p.y,rho:Xt}):n.on?l(n.f).thrust*n.spin:0,Pe=t.assist?H.clamp((O/Math.max(G,1))**2,.22,1):1,ge=t.pitch;if(t.assist&&Math.abs(t.pitch)>=.05){let $=H.degToRad(t.onGround?5:15);ge=t.pitch*H.clamp(2-t.w.z*Math.sign(t.pitch)/$,-.5,1);let j=Math.asin(H.clamp(new d(1,0,0).applyQuaternion(t.q).y,-1,1));t.pitch>0&&t.p.y-h.ground<.15*C*1.6&&(ge=Math.min(ge,t.pitch*H.clamp((xt-H.degToRad(1)-j)/H.degToRad(1.5),-.5,1)))}let Ye=-ge*H.degToRad(16)*Pe,Po=t.roll*H.degToRad(20)*Pe,Ae=-t.yaw*H.degToRad(22)*Math.max(Pe,.45),Ne=1-g.t;h.autoFlap&&(t.flap+=(h.autoFlap(G,Ne)-t.flap)*Math.min(1,o*.8));let Yt=t.flap*.8,ye=m.z+m.a*tt+m.flap*Yt-m.de*Ye*.1;Math.abs(tt)>m.stall&&(ye=Math.sign(tt)*(m.a*m.stall)*Math.max(.35,1-(Math.abs(tt)-m.stall)*3)+m.flap*Yt*.5);let Ao=w.z+w.k*ye*ye+w.flap*Yt+w.gear*Ne+.4*Math.max(0,Math.abs(tt)-m.stall),ce=new d;if(G>.5){let $=P.clone().normalize(),j=new d(0,0,1).cross($).normalize();ce.addScaledVector(j,kt*u.S*ye),ce.addScaledVector($,-kt*u.S*Ao),ce.z+=-kt*u.S*.6*K}ce.x+=Xe;let Je=t.w.x*u.b/(2*G),Ie=t.w.y*u.b/(2*G),Ue=t.w.z*u.c/(2*G),Io=u.m*Ce/Math.max(1,kt*u.S)-m.flap*Yt;t.trim+=(-T.a*H.clamp(Io/m.a,0,m.stall*.7)-T.flap*Yt-t.trim)*Math.min(1,o*.8);let Uo=t.onGround?0:t.trim,Lt=new d(kt*u.S*u.b*(V.b*K+V.p*Je+V.da*Po+V.r*Ie),kt*u.S*u.b*(A.b*-K+A.r*Ie+A.dr*Ae),kt*u.S*u.c*(T.z+T.a*tt+T.q*Ue+T.de*Ye+T.flap*Yt+Uo));if(t.assist&&G>8*J){let $=new d(0,0,1).applyQuaternion(t.q),j=Math.asin(H.clamp(-$.y,-1,1)),mt=Math.asin(H.clamp(t.v.y/G,-1,1)),Mt=kt*u.S,ht=Math.abs(t.roll)>=.05;ht&&(t.bankHold=j);let ue=Math.abs(t.bankHold??0)<H.degToRad(12)?0:H.clamp(t.bankHold,-.79,.79);ht?Lt.x+=Mt*u.b*-.2*Je:Lt.x+=u.I.x*6*(.8*(ue-j)-t.w.x);let Gt=u.m*Ce/Math.max(1,Mt*u.S)*(1/Math.max(.45,Math.cos(j))-1)/m.a,Nt=Math.abs(t.pitch)>=.05;(Nt||t.onGround)&&(t.pathHold=H.clamp(mt,0,.26)),Nt?Lt.z+=Mt*u.c*-3*Ue:Lt.z+=Mt*u.c*(-.6*(mt-(t.pathHold??0))-3*Ue-T.a*Gt)+u.I.z*4*(.8*((t.pathHold??0)-mt)-t.w.z),Lt.z+=Mt*u.c*-2.5*Math.max(0,tt-.8*m.stall);let qe=-(Ce*Math.tan(H.clamp(j,-1.2,1.2)))/G*Math.cos(j)*u.b/(2*G);Lt.y+=Mt*u.b*(-.03*K-.5*(Ie-qe))}let Le=ce.clone().applyMatrix4(_);Le.y-=u.m*Ce;let to=new d,Re=!1,le=g.t<.05?E:F;for(let $ of le){let j=$.p.clone().applyQuaternion(t.q),mt=j.clone().add(t.p),Mt=nt().heightAt(mt.x,mt.z)-mt.y;if(Mt<=0)continue;Mt>.3*C&&L("contra el terreno"),Re=!0;let ht=t.v.clone().add(new d().copy(t.w).applyQuaternion(t.q).cross(j)),ue=Math.max(0,1250*at*7.2*Mt/C-36*at*7.2*ht.y),de=new d(0,ue,0),Gt=new d(1,0,0).applyQuaternion(t.q).setY(0).normalize(),Nt=new d(0,1,0).cross(Gt),qe=le===F?.5:.02+.5*t.brake,eo=u.m/le.length,De=ht.dot(Gt);de.addScaledVector(Gt,-Math.sign(De)*Math.min(Math.abs(De)*40*at,qe*ue,.5*eo*Math.abs(De)/o));let oo=$.steer?ht.dot(Nt)+Gt.dot(ht)*Ae*.8:ht.dot(Nt),no=Math.min(.9*ue,.5*eo*Math.abs(oo)/o+($.steer?Math.abs(Gt.dot(ht)*Ae)*400*at:0));de.addScaledVector(Nt,-H.clamp(oo*400*at,-no,no)),Le.add(de),to.add(j.clone().cross(de)),le===F&&-ht.y>2.5&&L("aterrizaje de panza demasiado fuerte"),le===E&&-ht.y>4&&L("aterrizaje demasiado fuerte, se rompi\xF3 el tren")}t.v.addScaledVector(Le,o/u.m),t.p.addScaledVector(t.v,o);for(let $ of z){let j=U.copy($).applyQuaternion(t.q).add(t.p),mt=nt().hit(j);if(mt){L(`choque contra ${mt}`);break}if(nt().heightAt(j.x,j.z)-j.y>.03*C){L($.z?"una punta de ala toc\xF3 el suelo":$.x>0?"el morro contra el suelo":"la cola contra el suelo");break}}let Ge=Lt.add(to.applyMatrix4(N)),Lo=new d(u.I.x*t.w.x,u.I.y*t.w.y,u.I.z*t.w.z),Be=t.w.clone().cross(Lo);t.w.x+=(Ge.x-Be.x)/u.I.x*o,t.w.y+=(Ge.y-Be.y)/u.I.y*o,t.w.z+=(Ge.z-Be.z)/u.I.z*o,Re&&t.w.multiplyScalar(.995);let we=t.q.clone().multiply(new he(t.w.x*o*.5,t.w.y*o*.5,t.w.z*o*.5,0));return t.q.x+=we.x,t.q.y+=we.y,t.q.z+=we.z,t.q.w+=we.w,t.q.normalize(),f({roll:t.roll,pitch:t.pitch,yaw:t.yaw,flap:t.flap}),t.onGround=Re,{V:G,alpha:tt,onGround:Re,thrust:Xe}}let k={V:0,alpha:0,onGround:!0,thrust:0},ut=!1;function zt(o,x){ut=!0,a=x;for(let S=0;S<8;S++)k=X(o/8);return k}let Qt=new d(-3.4*C,.9*C,0);function Ct(o){if(t.crashed){ke(`<b>Accidente</b> \xB7 ${t.crashWhy}<br>${R()?"Reinicio":"R"} para volver a la pista`);return}if(!ut){a=(v==null?void 0:v.read())??null;for(let N=0;N<8;N++)k=X(o/8)}se(o,k),nt().setWind(Z,o),e.position.copy(t.p),h.cg&&e.position.sub(U.copy(h.cg).applyQuaternion(t.q)),e.quaternion.copy(t.q);let x=new d(1,0,0).applyQuaternion(t.q),S=new d(0,1,0).applyQuaternion(t.q);if(t.cam==="chase"){let N=(i.aspect<1?2.6:3.4)*C,G=x.clone().multiplyScalar(-N).add(new d(0,N*.27,0));Qt.lerp(G,Math.min(1,o*3)),i.position.copy(t.p).add(Qt),i.up.set(0,1,0),i.lookAt(t.p.clone().addScaledVector(x,2*C).add(new d(0,(R()?-.8:-.5)*C,0)))}else i.position.copy(t.p).addScaledVector(x,h.eye[0]).addScaledVector(S,h.eye[1]),i.up.copy(S),i.lookAt(i.position.clone().addScaledVector(x,10*C).addScaledVector(S,-1.7*C));let b=t.cam==="chase"?null:70;b&&i.fov!==b&&(i.fov=b,i.updateProjectionMatrix()),!b&&t.cam!==Ct.cam&&Ve(),t.cam!==Ct.cam&&Zt(t.cam!=="cockpit"),Ct.cam=t.cam;let q=h.hud?null:l(n.f),Et=Math.max(0,t.p.y-nt().heightAt(t.p.x,t.p.z)),Y=k.V*3.6,W=t.v.y,_=k.alpha>m.stall;if(innerWidth<560){ke(`<b>${Y.toFixed(0)}</b> km/h \xB7 <b>${Et.toFixed(0)}</b> m \xB7 ${W>=0?"+":""}${W.toFixed(1)} m/s<br>`+(h.hud?h.hud(k,t,!0):n.on?`<b>${Math.round(q.n*n.spin/1e3)}k</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 gas ${(t.throttle*100).toFixed(0)} %`:"MW54 apagada \xB7 Motor para arrancar")+(_?"<br><b>P\xC9RDIDA</b> \xB7 baja el morro":t.brake?"<br>frenos":""));return}ke(`<b>${Y.toFixed(0)}</b> km/h \xB7 <b>${Et.toFixed(1)}</b> m \xB7 ${W>=0?"+":""}${W.toFixed(1)} m/s \xB7 \u03B1 ${H.radToDeg(k.alpha).toFixed(0)}\xB0<br>`+(h.hud?h.hud(k,t,!1):`MW54 ${n.on?`<b>${Math.round(q.n*n.spin).toLocaleString("es-ES")}</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 EGT ${Math.round(15+(q.egt-15)*n.heat)} \xB0C`:`apagada (${R()?"Motor":"E"} para arrancar)`} \xB7 gas ${(t.throttle*100).toFixed(0)} %`)+`<br>Viento ${Z.length().toFixed(1)} m/s \xB7 Tren ${g.t<.05?"abajo":g.t>.95?"arriba":"en tr\xE1nsito"} \xB7 flaps ${h.autoFlap?"auto ":""}${(t.flap*(h.flapDeg??40)).toFixed(0)}\xB0 \xB7 gir\xF3scopo ${t.assist?"s\xED":"no"}${t.brake?" \xB7 frenos":""}${_?" \xB7 <b>P\xC9RDIDA</b>":""}`)}function Zt(o){for(let x of h.canopy??[])x.visible=o}let Ze="";function ke(o){o!==Ze&&(Ze=o,document.getElementById("hud").innerHTML=o)}function Ve(){i.fov=H.clamp(H.radToDeg(2*Math.atan(Math.tan(H.degToRad(28))/i.aspect)),40,66),i.updateProjectionMatrix()}function Fe(o,x=o){o&&nt(),o&&!ot.visible&&(At??=Rt(),$t??=new zo(s).fromScene(Pt,0,1,2e4,{size:D}).texture,It=r.background,r.background=At,Ht=r.environment,dt=r.environmentIntensity,r.environment=$t,r.environmentIntensity=.55),!o&&ot.visible&&(r.background=It,r.environment=Ht,r.environmentIntensity=dt),ot.visible=o,M.visible=x;let S=Math.sqrt(y);r.fog=o?new go(11124692,900*S,(c?4500:6500)*S):null,i.up.set(0,1,0),i.near=o?.004*C:.01,i.far=o?12e3*y:50,o?Ve():(i.fov=32,i.updateProjectionMatrix())}return{enter(){Fe(!0),Ot(),v==null||v.reset(0),addEventListener("keydown",ve),addEventListener("keyup",Kt),Qt.set(-3.4*C,.9*C,0)},exit(){Fe(!1),removeEventListener("keydown",ve),removeEventListener("keyup",Kt),st.clear(),Zt(!0),Ct.cam=null,document.fullscreenElement&&document.exitFullscreen().catch(()=>{}),e.position.copy(ie.pos),e.quaternion.copy(ie.quat)},update:Ct,simulate:zt,endTest(){ut=!1},fit:Ve,showWorld:Fe,home:ie,get terrain(){return nt()},airframe:h,state:t}}var _e=4;function Ke(r){let s=(c,p)=>{let f=new Float32Array(c*c),g=p;for(let v=0;v<f.length;v++)g=g*1664525+1013904223>>>0,f[v]=g/4294967296;return(v,h)=>{let D=v*c,u=h*c,m=Math.floor(D),w=Math.floor(u),T=D-m,V=u-w;T=T*T*(3-2*T),V=V*V*(3-2*V);let A=(E,z)=>f[(z%c+c)%c*c+(E%c+c)%c];return(A(m,w)*(1-T)+A(m+1,w)*T)*(1-V)+(A(m,w+1)*(1-T)+A(m+1,w+1)*T)*V}},i=[[5,.25],[12,.25],[30,.2],[80,.15],[200,.15]].map(([c,p],f)=>[s(c,7+f*31),p]),e=[s(3,101),s(11,202)],l=new Uint8ClampedArray(r*r*4),n=new Uint8ClampedArray(r*r*4);for(let c=0;c<r;c++)for(let p=0;p<r;p++){let f=p/r,g=c/r,v=0;for(let[V,A]of i)v+=V(f,g)*A;let h=Math.random(),D=h>.985?.12*Math.random():h<.01?-.16*Math.random():(Math.random()-.5)*.04,u=36+(v-.5)*12+D*110,m=(c*r+p)*4;l[m]=u,l[m+1]=u+2,l[m+2]=u+5,l[m+3]=255;let T=160+(.5*e[0](f,g)+.5*e[1](f,g)-.5)*60+Math.abs(D)*300;n[m]=n[m+1]=n[m+2]=T,n[m+3]=255}return{c:l,r:n}}function Yo(r,s){let i=[["#24262a"],["#a0a0a0"]].map(([n])=>{let c=document.createElement("canvas");c.width=c.height=s;let p=c.getContext("2d");return p.fillStyle=n,p.fillRect(0,0,s,s),c}),e=i.map(n=>{let c=new Ft(n);return c.wrapS=c.wrapT=xe,c.anisotropy=r.capabilities.getMaxAnisotropy(),c});e[0].colorSpace=Bt;let l=({c:n,r:c})=>{[n,c].forEach((p,f)=>{i[f].getContext("2d").putImageData(new ImageData(p,s,s),0,0),e[f].needsUpdate=!0})};try{let n=`onmessage = (e) => { const o = (${Ke})(e.data); postMessage(o, [o.c.buffer, o.r.buffer]); close(); };`,c=URL.createObjectURL(new Blob([n],{type:"text/javascript"})),p=new Worker(c);p.onmessage=f=>{l(f.data),URL.revokeObjectURL(c)},p.onerror=f=>{f.preventDefault(),URL.revokeObjectURL(c),l(Ke(s))},p.postMessage(s)}catch{l(Ke(s))}return e}function No(r,s,i){r.onBeforeCompile=e=>{e.uniforms.uFade={value:new ho(s,i)},e.uniforms.uBg={value:new it(855826)},e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;
uniform vec2 uFade;
uniform vec3 uBg;`).replace("#include <tonemapping_fragment>",`gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(uFade.x, uFade.y, length(vFloor)));
#include <tonemapping_fragment>`)}}function Jo(r,{W:s,D:i,box:e,dash:l,stops:n,stop:c}){let p=Math.min(512,2600/s),f=document.createElement("canvas");f.width=s*p,f.height=i*p;let g=f.getContext("2d"),v=E=>(E+s/2)*p,h=E=>(E+i/2)*p,D="#d9a93a";g.fillStyle=D;for(let[E,z]of[[e.x0,1],[e.x1,-1]])for(let[F,y]of[[e.z0,1],[e.z1,-1]])g.fillRect(Math.min(v(E),v(E+z*e.arm)),Math.min(h(F),h(F+y*e.w)),e.arm*p,e.w*p),g.fillRect(Math.min(v(E),v(E+z*e.w)),Math.min(h(F),h(F+y*e.arm)),e.w*p,e.arm*p);let[u,m,w]=l;for(let E=e.x0+m/2;E<e.x1-1.5*m;E+=m)g.fillRect(v(E),h(-w/2),u*p,w*p);let T=m*.7;g.beginPath(),g.moveTo(v(e.x1-T*.3),h(0)),g.lineTo(v(e.x1-T),h(-T*.28)),g.lineTo(v(e.x1-T),h(T*.28)),g.closePath(),g.fill(),g.fillStyle="#e6e2d6";for(let[E,z]of n)g.fillRect(v(E-c[0]*2.3),h(z-c[1]/2),c[0]*p,c[1]*p);g.globalCompositeOperation="destination-out";for(let E=0;E<14e3;E++)g.fillStyle=`rgba(0,0,0,${Math.random()*.6})`,g.fillRect(Math.random()*f.width,Math.random()*f.height,1+Math.random(),1+Math.random());let V=new Ft(f);V.colorSpace=Bt,V.anisotropy=r.capabilities.getMaxAnisotropy();let A=new Q(new wt(s,i),new ft({map:V,transparent:!0,roughness:.5,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));return A.rotation.x=-Math.PI/2,A.receiveShadow=!0,A}function tn({w:r,d:s,x:i}){let e=document.createElement("canvas");e.width=e.height=256;let l=e.getContext("2d"),n=l.createRadialGradient(128,128,0,128,128,128);n.addColorStop(0,"rgba(0,0,0,0.55)"),n.addColorStop(.5,"rgba(0,0,0,0.22)"),n.addColorStop(1,"rgba(0,0,0,0)"),l.fillStyle=n,l.fillRect(0,0,256,256);let c=new Q(new wt(r,s),new po({map:new Ft(e),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));return c.rotation.x=-Math.PI/2,c.position.x=i,c}function un(r,{y:s,fade:i,stand:e,ao:l,res:n=2048}){let[c,p]=Yo(r,n),f=Math.ceil(i[1]*2.2/_e);for(let D of[c,p])D.repeat.set(f,f);let g=new ft({map:c,roughnessMap:p,roughness:.7,metalness:0,envMapIntensity:.35});No(g,i[0],i[1]);let v=new Vt,h=new Q(new wt(_e*f,_e*f),g);return h.rotation.x=-Math.PI/2,h.receiveShadow=!0,v.add(h,Jo(r,e),tn(l)),v.position.y=s,v}var Me=64;function Qe(r,s){for(let l=0;l<r.length-1;l++){let[n,c,p]=r[l],[f,g,v]=r[l+1];if(s<=f){let h=(s-n)/Math.max(1e-6,f-n),D=p+(v-p)*h;return c.map((u,m)=>(u+(g[m]-u)*h)*D)}}let[,i,e]=r[r.length-1];return i.map(l=>l*e)}function hn(r,s,{steps:i=40}={}){var v,h,D;let e=new Float32Array(Me*2*4),l=new Ro(e,Me,2,uo,co);l.magFilter=l.minFilter=io,l.wrapS=l.wrapT=so;let n={uTime:{value:0},uIntensity:{value:0},uReach:{value:1},uDiamond:{value:0},uSpacing:{value:((v=s.diamonds)==null?void 0:v.spacing)??.1},uCount:{value:((h=s.diamonds)==null?void 0:h.count)??6},uDiaColor:{value:new it(...((D=s.diamonds)==null?void 0:D.color)??[1,.85,.6])},uGrad:{value:l},uTurb:{value:s.turbulence??1}},c=new be({uniforms:n,transparent:!0,depthWrite:!1,blending:ro,side:Te,defines:{STEPS:i},vertexShader:`
      varying vec3 vLocal; varying vec3 vCam;
      void main(){
        vLocal = position;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
      }`,fragmentShader:`
      uniform float uTime, uIntensity, uReach, uDiamond, uSpacing, uCount, uTurb;
      uniform vec3 uDiaColor; uniform sampler2D uGrad;
      varying vec3 vLocal; varying vec3 vCam;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec2 box(vec3 ro, vec3 rd){
        vec3 inv = 1. / rd; vec3 t0 = (vec3(-1., -1., -1.) - ro) * inv; vec3 t1 = (vec3(0., 1., 1.) - ro) * inv;
        vec3 tmin = min(t0, t1), tmax = max(t0, t1);
        return vec2(max(max(tmin.x, tmin.y), tmin.z), min(min(tmax.x, tmax.y), tmax.z));
      }
      void main(){
        vec3 ro = vCam; vec3 rd = normalize(vLocal - vCam);
        vec2 t = box(ro, rd);
        t.x = max(t.x, 0.);
        if (t.y <= t.x) discard;
        float dt = (t.y - t.x) / float(STEPS);
        vec3 acc = vec3(0.);
        // tramado fijo por p\xEDxel (ruido de gradiente entrelazado): reparte los pasos sin cambiar de un cuadro al otro, as\xED
        // el volumen se ve continuo; un desfase aleatorio nuevo en cada cuadro hac\xEDa hervir la llama como chispas
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * dt;
        for (int i = 0; i < STEPS; i++){
          vec3 p = ro + rd * (t.x + jitter + dt * float(i));
          float u = clamp(-p.x, 0., 1.);
          float rho = length(p.yz);
          // envolvente: sale con el ancho de la tobera, se abre y se deshace al final
          float R = mix(.62, 1., smoothstep(0., .8, u));
          float Rc = .5 * (1. - .45 * u);
          float turb = mix(1., .55 + .9 * n3(vec3(u * 16. - uTime * 9., p.y * 4., p.z * 4.)), uTurb * smoothstep(.05, .6, u));
          float body = (1. - smoothstep(Rc * .25, R, rho)) * turb;
          float fade = 1. - smoothstep(.45 * uReach, uReach, u);
          vec3 core = texture2D(uGrad, vec2(u, .25)).rgb;
          vec3 edge = texture2D(uGrad, vec2(u, .75)).rgb;
          vec3 col = mix(core, edge, smoothstep(Rc * .35, R, rho)) * body;
          // diamantes de choque: en cada celda, un rombo (ondas oblicuas) con un nudo brillante en el centro
          float cell = (u - .04) / uSpacing;
          float k = floor(cell);
          float d = fract(cell);
          float alive = step(0., cell) * (1. - smoothstep(uCount - 1.5, uCount, k));
          float wk = 1. - k / uCount;
          float Rd = Rc * .95;
          // el rombo es s\xF3lo un realce tenue y el nudo un punto peque\xF1o: con 0,6 y 3,2 la exposici\xF3n los quemaba a blanco
          // y en el F-14 y el F-22 se ve\xEDan rombos blancos enormes en vez de una llama con nudos
          float diamond = 1. - smoothstep(.8, 1., rho / Rd + abs(2. * d - 1.));
          float knot = exp(-pow((d - .5) * 7., 2.)) * exp(-pow(rho / (Rd * .35), 2.));
          vec3 dia = uDiaColor * (diamond * .22 + knot * 1.3) * wk * alive;
          float gap = 1. - uDiamond * .18 * smoothstep(.06, .12, u) * (1. - diamond);
          acc += (col * gap + dia * uDiamond) * fade * dt;
        }
        gl_FragColor = vec4(acc * uIntensity, 1.);
      }`}),p=[],f={};function g(u){let m=Object.keys(s.modes);for(let w=0;w<2;w++)for(let T=0;T<Me;T++){let V=T/(Me-1),A=[0,0,0];for(let E of m){if(!u[E])continue;let z=Qe(s.modes[E][w?"edge":"core"],V);for(let F=0;F<3;F++)A[F]+=z[F]*u[E]}e.set([A[0],A[1],A[2],1],(w*Me+T)*4)}l.needsUpdate=!0}return{add(u,m,{length:w,r:T,h:V=1,w:A=1,light:E=!0}){let z=new Jt(1,2,2);z.translate(-.5,0,0);let F=new Q(z,c);F.position.copy(m),F.scale.set(w,T*V,T*A),F.frustumCulled=!1,F.userData.noAO=!0,F.visible=!1,u.add(F);let y=null;return E&&s.light&&(y=new So(16755302,0,s.light.distance,2),y.position.copy(m).add(new d(-w*.12,0,0)),u.add(y)),p.push({mesh:F,lamp:y}),F},update({w:u,level:m,optimal:w,reach:T=1,time:V,visible:A}){Object.keys(u).some(y=>Math.abs((f[y]??0)-u[y])>.01)&&(f={...u},g(f)),n.uTime.value=V,n.uIntensity.value=m*(s.brightness??1),n.uDiamond.value=w,n.uReach.value=T;let E=Qe(Object.values(s.modes)[0].core,.1),z=[0,0,0];for(let[y,C]of Object.entries(f)){if(!C)continue;let O=Qe(s.modes[y].core,.15);z=z.map((J,at)=>J+O[at]*C)}let F=Math.max(...z,.001);for(let y of p)y.mesh.visible=A&&m>.01,y.lamp&&(y.lamp.visible=y.mesh.visible,y.lamp.color.setRGB(z[0]/F,z[1]/F,z[2]/F),y.lamp.intensity=s.light.intensity*m*Math.min(1,F/2)*(.92+.08*Math.sin(V*37+E[0])))}}}export{sn as a,cn as b,un as c,hn as d};
