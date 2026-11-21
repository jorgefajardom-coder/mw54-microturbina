import{B as uo,Ba as To,Ea as Se,F as ho,G as fo,Ga as je,Ha as xo,I as po,Ia as bo,Ma as It,Oa as Ho,Pa as fe,Q as qt,Qa as So,Sa as zo,Ta as Tt,U as b,V as Eo,W as he,Wa as ft,X as d,Za as pe,aa as mo,da as be,e as Te,f as io,fa as it,h as co,ha as vo,ja as Dt,jb as Co,ka as Mo,la as $e,ma as Q,na as Jt,oa as go,pa as He,sa as Ro,ta as yo,tb as Oe,ua as At,v as xe,va as We,w as lo,wa as wo}from"./chunk-V5OSS73Z.js";var Ee=class n extends Q{constructor(){let r=n.SkyShader,i=new He({name:r.name,uniforms:go.clone(r.uniforms),vertexShader:r.vertexShader,fragmentShader:r.fragmentShader,side:Te,depthWrite:!1});super(new Jt(1,1,1),i),this.isSky=!0}};Ee.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new d},up:{value:new d(0,1,0)}},vertexShader:`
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

		}`};var{smoothstep:xt,clamp:ko}=b,me=12e3,te={x:120,z:60,rx:750,rz:600},nt={x:-480,z:680,r:170},ee=(n,r)=>{let i=Math.sin(n*127.1+r*311.7)*43758.5453;return i-Math.floor(i)};function Vo(n,r){let i=Math.floor(n),e=Math.floor(r),l=n-i,a=r-e;l=l*l*(3-2*l),a=a*a*(3-2*a);let c=ee(i,e),p=ee(i+1,e),f=ee(i,e+1),g=ee(i+1,e+1);return c+(p-c)*l+(f-c)*a+(c-p-f+g)*l*a}function ze(n,r,i=5){let e=0,l=.5;for(let a=0;a<i;a++)e+=l*Vo(n,r),n*=2.03,r*=2.03,l*=.5;return e}var qo=(n,r)=>{let i=0,e=.5;for(let l=0;l<5;l++)i+=e*(1-Math.abs(Vo(n,r)*2-1))**2,n*=2.1,r*=2.1,e*=.5;return i},_e=(n,r)=>Math.hypot((n-te.x)/te.rx,(r-te.z)/te.rz);function Fo(n,r){let i=_e(n,r),e=Math.max(xt(Math.abs(r),70,140),xt(Math.abs(n-120),260,340)),l=(ze(n/260,r/260,3)-.5)*3*e;return l+=xt(i,1,1.7)*(ze(n/520+7,r/520+3)*110-15),l+=xt(i,2.1,3.4)*qo(n/1400,r/1400)*520,l}function Do(n,r){let i=(n-nt.x)**2+(r-nt.z)**2;return Fo(n,r)-26*Math.exp(-i/(nt.r*nt.r))}function Po({lite:n,scale:r=1,vscale:i=r}){let e=r,l=i,a=Math.min(r,2.5),c=Math.min(r,1.6),p=new At,f=n?160:240,g=new Tt(me,me,f,f);g.rotateX(-Math.PI/2);let M=g.attributes.position,h=new Float32Array((f+1)*(f+1));for(let s=0;s<M.count;s++){let y=Do(M.getX(s),M.getZ(s));M.setY(s,y),h[s]=y}g.computeVertexNormals();let B=Fo(nt.x,nt.z)-7,u=[[.64,.58,.34],[.25,.37,.16],[.42,.33,.22],[.44,.56,.27],[.55,.52,.3]],v=new Float32Array(M.count*3),T=new it,x=new it(.22,.37,.13),V=new it(.32,.46,.17),A=new it(.42,.39,.35),E=new it(.92,.94,.96),z=new it(.62,.57,.44),F=g.attributes.normal;for(let s=0;s<M.count;s++){let y=M.getX(s),U=M.getZ(s),L=M.getY(s);T.copy(x).lerp(V,ze(y/90,U/90,3));let P=_e(y,U),Y=ee(Math.floor(y/160)+.5,Math.floor(U/160)+.5);P<1.5&&Y<.55*(1-xt(P,1,1.5))&&Math.abs(U)>80&&T.setRGB(...u[Math.floor(ee(Math.floor(y/160),Math.floor(U/160)+9)*u.length)]),Math.abs(U)<70&&Math.abs(y-120)<300&&T.lerp(new it(.4,.53,.26),.6);let k=1-F.getY(s);T.lerp(A,xt(k,.12,.3)),T.lerp(E,xt(L,300,380)*(1-xt(k,.3,.5))),L<B+1.5&&Math.hypot(y-nt.x,U-nt.z)<nt.r*1.8&&T.lerp(z,.7),v.set([T.r,T.g,T.b],s*3)}g.setAttribute("color",new Dt(v,3));let R=document.createElement("canvas");R.width=R.height=256;let C=R.getContext("2d");C.fillStyle="#d8d8d8",C.fillRect(0,0,256,256);for(let s=0;s<9e3;s++){let y=150+Math.random()*105;C.fillStyle=`rgb(${y},${y},${y})`,C.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*2,1+Math.random()*3)}let O=new It(R);O.wrapS=O.wrapT=xe,O.colorSpace=qt,O.anisotropy=n?2:8;let tt=g.attributes.uv;for(let s=0;s<tt.count;s++)tt.setXY(s,M.getX(s)/24,M.getZ(s)/24);let at=new Q(g,new pe({vertexColors:!0,map:O}));at.scale.set(e,l,e),at.receiveShadow=!0,p.add(at);let ct=new Q(new Ho(nt.r*2.2,48),new ft({color:2902622,roughness:.08,metalness:.2,transparent:!0,opacity:.88}));ct.rotation.x=-Math.PI/2,ct.position.set(nt.x*e,B*l,nt.z*e),ct.scale.set(e,e,1),p.add(ct);let gt=me/f;function bt(s,y){return l*Z(s/e,y/e)}function Z(s,y){let U=ko((s+me/2)/gt,0,f-1e-6),L=ko((y+me/2)/gt,0,f-1e-6),P=Math.floor(U),Y=Math.floor(L),k=U-P,ut=L-Y,Vt=h[Y*(f+1)+P],Qt=h[Y*(f+1)+P+1],Ft=h[(Y+1)*(f+1)+P],Zt=h[(Y+1)*(f+1)+P+1];return k+ut<1?Vt+(Qt-Vt)*k+(Ft-Vt)*ut:Zt+(Ft-Zt)*(1-k)+(Qt-Zt)*(1-ut)}let q=25*e,Rt=new Map,ot=[],yt=(s,y)=>`${Math.floor(s/q)},${Math.floor(y/q)}`;function $t(s){let y=yt(s.x,s.z);Rt.has(y)||Rt.set(y,[]),Rt.get(y).push(s)}function Ht(s){for(let L of ot)if(s.x>L.x0&&s.x<L.x1&&s.z>L.z0&&s.z<L.z1&&s.y<L.top)return L.name;let y=Math.floor(s.x/q),U=Math.floor(s.z/q);for(let L=-1;L<=1;L++)for(let P=-1;P<=1;P++){let Y=Rt.get(`${y+L},${U+P}`);if(Y){for(let k of Y)if(s.y>k.y0&&s.y<k.top&&(s.x-k.x)**2+(s.z-k.z)**2<k.r*k.r)return k.name}}return null}let wt=new pe({color:7171176}),pt=(s,y,U,L)=>{let P=new Q(new Tt(s*(s>200?e:a),y*a),wt);P.rotation.x=-Math.PI/2,P.position.set(U*e,.02,L*a),P.receiveShadow=!0,p.add(P)};pt(300,7,120,-28),pt(8,22,20,-14),pt(8,22,220,-14),pt(110,34,120,-56);let Ut=new ft({color:9080724,roughness:.6,metalness:.3}),St=new ft({color:5988455,roughness:.5,metalness:.4});for(let s of[90,150]){let y=new Q(new Jt(26*a,6*a,18*a),Ut);y.position.set(s*e,3*a,-84*a);let U=new Q(new fe(9*a,9*a,26*a,20,1,!1,0,Math.PI),St);U.rotation.z=Math.PI/2,U.position.set(s*e,6*a,-84*a),U.scale.set(.45,1,1),y.castShadow=U.castShadow=!0,ot.push({name:"un hangar",x0:s*e-13*a,x1:s*e+13*a,z0:-93*a,z1:-75*a,top:10*a}),p.add(y,U)}let zt=new Q(new fe(.06,.08,6,6),new ft({color:14540253}));zt.position.set(60*e,3*a,-22*a),zt.scale.setScalar(a),$t({name:"el m\xE1stil de la manga",x:60*e,z:-22*a,y0:0,top:6.2*a,r:.2*a}),p.add(zt);let dt=new At;dt.position.set(60*e,5.9*a,-22*a),dt.scale.setScalar(a);let m=new fe(.35,.16,2.6,12,5,!0);m.rotateZ(-Math.PI/2),m.translate(1.3,0,0);let I=[],rt=m.attributes.position;for(let s=0;s<rt.count;s++){let y=Math.floor(rt.getX(s)/.52)%2;I.push(...y?[.95,.95,.95]:[1,.45,.12])}m.setAttribute("color",new Mo(I,3));let lt=new Q(m,new ft({vertexColors:!0,side:io,roughness:.8}));dt.add(lt),p.add(dt);let Ct=0;function Lt(s,y=1/60){let U=Math.hypot(s.x,s.z);Ct+=y,dt.rotation.y=Math.atan2(-s.z,s.x)+Math.sin(Ct*3.1)*.05,dt.rotation.z=-(1-xt(U,.5,7))*1.2+Math.sin(Ct*4.3)*.03}let kt=n?700:2200,oe=new fe(.25,.4,3,5);oe.translate(0,1.5,0);let ne=new So(2.4,8,7);ne.translate(0,6.5,0);let ae=new zo(3,0);ae.translate(0,5,0);let re=new pe({flatShading:!0}),se=new Se(oe,new pe({color:4863526}),kt),X=new Se(ne,re,kt),Wt=new Se(ae,re,kt),jt=new be,t=new he,st=new d,ie=new d,Ot=0,Et=0,_t=0,Me=0,Kt=new it;for(;Ot<kt&&Me++<kt*40;){let s=te.x+(Math.random()*2-1)*3e3,y=te.z+(Math.random()*2-1)*2600,U=_e(s,y);if(Math.abs(y)<110&&Math.abs(s-120)<360||Math.hypot(s-nt.x,y-nt.z)<nt.r*1.1||ze(s/400+31,y/400+17,3)<(U<1?.56:.44)&&Math.random()>.04)continue;let P=Z(s,y);if(P>330||P<B+1)continue;let Y=P*l,k=P>60||U>1.2&&Math.random()<.7,ut=(.7+Math.random()*.8)*c,Vt=ut*(.9+Math.random()*.4);t.setFromAxisAngle(new d(0,1,0),Math.random()*Math.PI*2),jt.compose(ie.set(s*e,Y-.3,y*e),t,st.set(ut,Vt,ut)),$t({name:"un \xE1rbol",x:s*e,z:y*e,y0:Y-.3,top:Y-.3+(k?10.5:8)*Vt,r:(k?1.5:2.3)*ut}),se.setMatrixAt(Ot++,jt),Kt.setHSL(k?.3+Math.random()*.04:.22+Math.random()*.08,.45,k?.16+Math.random()*.06:.22+Math.random()*.08),k?(X.setMatrixAt(Et,jt),X.setColorAt(Et++,Kt)):(Wt.setMatrixAt(_t,jt),Wt.setColorAt(_t++,Kt))}se.count=Ot,X.count=Et,Wt.count=_t;for(let s of[se,X,Wt])s.castShadow=!n,s.instanceMatrix.needsUpdate=!0,s.instanceColor&&(s.instanceColor.needsUpdate=!0),p.add(s);return{group:p,heightAt:bt,setWind:Lt,hit:Ht,scale:e,side:a}}var $o=1.225,Ce=9.81,Wo={m:7.2,S:.34,b:1.34,c:.28,I:new d(.28,.85,.62)},jo={a:4.6,z:0,flap:.55,de:.35,stall:b.degToRad(15)},Oo={z:.028,k:.065,flap:.05,gear:.018},_o={z:0,a:-.9,q:-14,de:-1.15,flap:-.06},Ko={b:-.08,p:-.48,da:.2,r:.08},Qo={b:.13,r:-.18,dr:-.09},Zo=[{p:new d(.6,-.18,0),steer:!0},{p:new d(-.04,-.18,.238)},{p:new d(-.04,-.18,-.238)}],Xo=[[.78,-.025,0],[-.8,.05,0],[-.72,.39,0],[-.12,.04,.67],[-.12,.04,-.67],[.2,.19,0]].map(n=>new d(...n)),Yo=[[.5,-.07,0],[-.3,-.13,0],[-.04,-.045,.24],[-.04,-.045,-.24]].map(n=>({p:new d(...n)})),No={AC:Wo,CL:jo,CD:Oo,CM:_o,CR:Ko,CN:Qo,WHEELS:Zo,SKIN:Xo,BELLY:Yo,world:1,size:1,vref:22,ground:.185,eye:[.406,.1],tips:[new d(-.12,.04,.67),new d(-.12,.04,-.67)]};function ln({model:n,parts:r,S:i,m:e,AR:l,e:a,cd0:c,vref:p,eye:f,canopy:g=[],thrust:M,hud:h,world:B=10,flapDeg:u,autoFlap:v=!1}){let T=Math.sqrt(l*i),x=i/T;n.updateMatrixWorld(!0);let V=n.matrixWorld.clone().invert(),A=m=>new mo().setFromObject(m).applyMatrix4(V),E=A(n),z=E.max.x-E.min.x,R=r.filter(m=>/tren|gear|rueda|wheel/i.test(m.data.part+" "+(m.data.label??""))).map(m=>A(m.obj)).filter(m=>isFinite(m.min.y)).map(m=>({p:new d((m.min.x+m.max.x)/2,m.min.y,(m.min.z+m.max.z)/2)}));if(R.length<3){let m=E.min.y;R=[{p:new d(E.min.x+.78*z,m,0)},{p:new d(E.min.x+.38*z,m,.12*T)},{p:new d(E.min.x+.38*z,m,-.12*T)}]}R.sort((m,I)=>I.p.x-m.p.x),R[0].steer=!0;let C=R.slice(1).reduce((m,I)=>m+I.p.x,0)/(R.length-1),O=new d(C+.1*(R[0].p.x-C),(E.min.y+E.max.y)/2,0);for(let m of R)m.p.sub(O);let tt=Math.min(...R.map(m=>m.p.y)),at=-tt+.02,ct=new d,gt=new d,bt=-1/0,Z=1/0,q=new d;n.traverse(m=>{if(!m.isMesh)return;let I=m.geometry.attributes.position,rt=V.clone().multiply(m.matrixWorld);for(let lt=0;lt<I.count;lt+=7)q.fromBufferAttribute(I,lt).applyMatrix4(rt),q.z>bt&&(bt=q.z,ct.copy(q)),q.z<Z&&(Z=q.z,gt.copy(q))});let Rt=new Set;for(let m of g)m.traverse(I=>Rt.add(I));let ot=-1/0;n.traverse(m=>{if(!m.isMesh||Rt.has(m))return;let I=m.geometry.attributes.position,rt=V.clone().multiply(m.matrixWorld);for(let lt=0;lt<I.count;lt+=3)q.fromBufferAttribute(I,lt).applyMatrix4(rt),Math.abs(q.x-f[0])<.4&&Math.abs(q.z)<.35&&q.y>ot&&(ot=q.y)});let yt=Math.max(f[1],ot+.15);ct.sub(O),gt.sub(O),E.min.sub(O),E.max.sub(O);let $t=[new d(E.max.x,(E.min.y+E.max.y)/2-.1*(E.max.y-E.min.y),0),new d(E.min.x,tt+.35*(E.max.y-tt),0),new d(E.min.x+.1*z,E.max.y,0),ct.clone(),gt.clone()],Ht=[[.75,0],[.3,0],[.45,.25],[.45,-.25]].map(([m,I])=>({p:new d(E.min.x+m*z,tt+.15*(E.max.y-tt),I*T*.5)})),wt=2*Math.PI*l/(2+Math.sqrt(l*l+4)),pt=b.degToRad(l<3?24:16),Ut=Math.sqrt(2*e*9.81/(1.225*i*(wt*pt+.35*.4))),St=(R[0].p.x-R[1].p.x)*.1,zt=2.5*e*9.81*St/(.5*1.225*p*p*i*x*b.degToRad(16)),dt=(m,I)=>{let rt=b.clamp((m-2*Ut)/(.6*Ut),0,1);return .5*I*(1-rt*rt*(3-2*rt))};return{AC:{m:e,S:i,b:T,c:x,I:new d(e*(.22*T)**2,e*(.32*z)**2,e*(.3*z)**2)},CL:{a:wt,z:.02,flap:.35,de:.3,stall:pt},CD:{z:c,k:1/(Math.PI*a*l),flap:.04,gear:.015},CM:{z:0,a:-.55,q:-10,de:-Math.max(.8,zt),flap:-.04},CR:{b:-.06,p:-.4,da:.12,r:.06},CN:{b:.1,r:-.15,dr:-.07},WHEELS:R,SKIN:$t,BELLY:Ht,world:B,size:z/1.6,vref:p,ground:at,eye:[f[0]-O.x,yt-O.y],canopy:g,tips:[ct,gt],thrust:M,hud:h,cg:O,flapDeg:u,autoFlap:v?dt:null}}function un({scene:n,renderer:r,camera:i,model:e,op:l,motor:a,lite:c,setGear:p,setSurfaces:f,gearState:g,pad:M,airframe:h=No,envSize:B=128}){let{AC:u,CL:v,CD:T,CM:x,CR:V,CN:A,WHEELS:E,SKIN:z,BELLY:F}=h,R=h.world,C=h.size,O=h.vref,tt=O/22,at=u.m/7.2,ct=Math.min(...E.map(o=>o.p.x)),gt=Math.min(...E.map(o=>o.p.y)),bt=b.degToRad(20);for(let o of z)o.x<ct-.05*C&&(bt=Math.min(bt,Math.atan2(o.y-gt,ct-o.x)));let Z=new At;Z.visible=!1,n.add(Z);let q=null;function Rt(){q=Po({lite:c,scale:R,vscale:R>1?3:1}),Z.add(q.group);let o=document.createElement("canvas");o.width=256,o.height=4096;let w=o.getContext("2d");w.fillStyle="#2b2c2e",w.fillRect(0,0,256,4096);for(let D=0;D<4e3;D++)w.fillStyle=`rgba(255,255,255,${Math.random()*.04})`,w.fillRect(Math.random()*256,Math.random()*4096,2,2);w.fillStyle="#e8e6e0";for(let D=300;D<3800;D+=160)w.fillRect(124,D,8,80);w.fillRect(8,0,6,4096),w.fillRect(242,0,6,4096);for(let D=0;D<8;D++)w.fillRect(24+D*26,60,14,160),w.fillRect(24+D*26,3876,14,160);let H=new It(o);H.colorSpace=qt,H.anisotropy=c?2:8;let S=new Q(new Tt(14*q.side*(R>1?1.3:1),320*R),new ft({map:H,roughness:.85}));return S.rotation.x=-Math.PI/2,S.rotation.z=Math.PI/2,S.position.set(120*R,.03,0),S.receiveShadow=!0,Z.add(S),q}let ot=()=>q??Rt(),yt=new Ee;yt.scale.setScalar(1e4);let $t=new d().setFromSphericalCoords(1,b.degToRad(60),b.degToRad(160));Object.assign(yt.material.uniforms.sunPosition.value,$t),yt.material.uniforms.turbidity.value=4,yt.material.uniforms.rayleigh.value=1.4;let Ht=new wo;Ht.add(yt);let wt=null;function pt(){let o=new yo(c?256:512,{type:fo});return new Ro(1,2e4,o).update(r,Ht),o.texture}let Ut=null,St=null,zt=null,dt=1,m=new At;Z.add(m);let I=70,rt=h.tips,lt=rt.map(()=>{let o=new $e;o.setAttribute("position",new Dt(new Float32Array(I*3),3)),o.setAttribute("color",new Dt(new Float32Array(I*4),4));let w=new xo(o,new je({vertexColors:!0,transparent:!0,depthWrite:!1}));return w.frustumCulled=!1,m.add(w),{geo:o,n:0}}),Ct=c?70:160,Lt=new $e,kt=new Float32Array(Ct*6),oe=new Float32Array(Ct*8);Lt.setAttribute("position",new Dt(kt,3)),Lt.setAttribute("color",new Dt(oe,4));let ne=new bo(Lt,new je({vertexColors:!0,transparent:!0,depthWrite:!1}));ne.frustumCulled=!1,m.add(ne);let ae=Array.from({length:Ct},()=>({p:new d,seed:Math.random()}));function re(o,w){let H=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0).applyQuaternion(t.q),S=new d(0,1,0).cross(H).normalize(),D=H.clone().cross(S).normalize(),mt=(.5+Math.random()*2.2)*C,N=Math.random()*Math.PI*2;o.p.copy(t.p).addScaledVector(H,(w?6+Math.random()*10:(Math.random()-.3)*16)*C).addScaledVector(S,Math.cos(N)*mt).addScaledVector(D,Math.sin(N)*mt*.7)}function se(o,w){let H=b.smoothstep(w.V,6*tt,30*tt),S=w.onGround?0:H*b.clamp(.25+w.alpha*5,0,1);rt.forEach((N,W)=>{let _=lt[W],J=_.geo.attributes.position.array,G=_.geo.attributes.color.array;J.copyWithin(3,0,(I-1)*3),G.copyWithin(4,0,(I-1)*4);let et=N.clone().applyQuaternion(t.q).add(t.p);J.set([et.x,et.y,et.z],0),G.set([1,1,1,S*.75],0),_.n=Math.min(I,_.n+1);for(let K=0;K<I;K++)G[K*4+3]*=K===0?1:.985;for(let K=0;K<I;K++){let Xt=K*3;J[Xt]+=X.x*o,J[Xt+1]+=(X.y-.15)*o,J[Xt+2]+=X.z*o}if(_.n<I)for(let K=_.n;K<I;K++)J.copyWithin(K*3,(_.n-1)*3,_.n*3),G[K*4+3]=0;_.geo.attributes.position.needsUpdate=_.geo.attributes.color.needsUpdate=!0});let D=X.clone().sub(t.v),mt=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0);for(let N=0;N<Ct;N++){let W=ae[N];W.p.addScaledVector(X,o);let _=W.p.clone().sub(t.p);(_.dot(mt)<-10*C||_.length()>20*C)&&re(W,!0);let J=1-b.smoothstep(W.p.distanceTo(t.p),1.5*C,9*C),G=H*J*(.25+.35*W.seed),et=W.p.clone().addScaledVector(D,-.05);kt.set([W.p.x,W.p.y,W.p.z,et.x,et.y,et.z],N*6),oe.set([.9,.95,1,G,.9,.95,1,0],N*8)}Lt.attributes.position.needsUpdate=Lt.attributes.color.needsUpdate=!0}let X=new d,Wt=new d(-1.6,0,.2);function jt(o,w){let H=.6+.4*Math.sin(o*.37)*Math.sin(o*.11+1.3),S=b.clamp(w/25,.1,1)*.55;X.copy(Wt).multiplyScalar(H),X.x+=S*(Math.sin(o*1.7)+.5*Math.sin(o*4.3+2)),X.y+=S*.6*(Math.sin(o*2.1+.7)+.5*Math.sin(o*5.9)),X.z+=S*(Math.sin(o*1.3+4)+.5*Math.sin(o*3.7+1))}let t={p:new d,v:new d,q:new he,w:new d,throttle:0,roll:0,pitch:0,yaw:0,flap:.5,brake:0,gearUp:!1,crashed:!1,cam:"chase",t:0,assist:!0},st=new Set,ie={pos:e.position.clone(),quat:e.quaternion.clone()};function Ot(){t.p.set(R>1?-34*R:0,h.ground,0),t.v.set(0,0,0),t.q.identity(),t.w.set(0,0,0),t.throttle=0,t.flap=.5,t.gearUp=!1,t.onGround=!0,t.hold=0,t.bankHold=0,t.trim=0,t.crashed=!1,t.crashWhy="",g.target=0;for(let o of lt)o.n=0;for(let o of ae)re(o,!1)}let Et={gear(){!t.onGround&&t.p.y>h.ground+1.3*Math.max(1,R*.4)&&(t.gearUp=!t.gearUp,g.target=t.gearUp?1:0)},flap(){h.autoFlap||(t.flap=t.flap>.6?0:t.flap+.5)},cam(){t.cam=t.cam==="chase"?"cockpit":"chase"},reset:Ot,engine(){a.on=!a.on},assist(){t.assist=!t.assist}},_t=o=>w=>{let H=w.key.toLowerCase();o&&!w.repeat&&(H==="g"&&Et.gear(),H==="f"&&Et.flap(),H==="c"&&Et.cam(),H==="r"&&Et.reset(),H==="e"&&Et.engine(),H==="t"&&Et.assist()),["w","s","a","d","q","e","shift","control","b","arrowup","arrowdown"," "].includes(H)&&w.preventDefault(),o?st.add(H):st.delete(H)},Me=_t(!0),Kt=_t(!1),s=null,y=()=>!!(M!=null&&M.touch),U=new d;function L(o){t.crashed||(t.crashed=!0,t.crashWhy=o,t.v.set(0,0,0),t.w.set(0,0,0))}let P=new d;function Y(o){let w=($,j)=>(st.has($)?1:0)-(st.has(j)?1:0),H=$=>Math.max(-1,Math.min(1,$)),S=s;t.pitch+=(H(w("s","w")+((S==null?void 0:S.pitch)??0))-t.pitch)*Math.min(1,o*6),t.roll+=(H(w("d","a")+((S==null?void 0:S.roll)??0))-t.roll)*Math.min(1,o*7);let D=H(w("z","x")+((S==null?void 0:S.yaw)??0)),mt=new d(1,0,0).applyQuaternion(t.q),N=Math.atan2(mt.z,mt.x),W=t.v.length();if(!t.onGround||Math.abs(D)>.02||W<1||W>25*tt)t.hold=N;else if(t.assist){let $=b.clamp(10*tt/W,.4,1);D=b.clamp(Math.atan2(Math.sin(N-t.hold),Math.cos(N-t.hold))*6+t.w.y*.4,-$,$)}t.yaw+=(D-t.yaw)*Math.min(1,o*5),(st.has("shift")||st.has("arrowup"))&&(t.throttle=Math.min(1,t.throttle+o*.5)),(st.has("control")||st.has("arrowdown"))&&(t.throttle=Math.max(0,t.throttle-o*.5)),(S==null?void 0:S.throttle)!=null&&(t.throttle=S.throttle),S!=null&&S.throttleRate&&(t.throttle=Math.min(1,Math.max(0,t.throttle+S.throttleRate*o*.6))),t.brake=st.has("b")||st.has(" ")?1:0,a.target=t.throttle;let _=new be().makeRotationFromQuaternion(t.q),J=_.clone().transpose();t.t+=o,jt(t.t,t.p.y),P.copy(t.v).sub(X).applyMatrix4(J);let G=Math.max(.01,P.length()),et=Math.atan2(-P.y,P.x),K=Math.asin(b.clamp(P.z/G,-1,1)),Xt=$o*Math.pow(Math.max(.05,1-22558e-9*Math.max(0,t.p.y)),4.2559),Pt=.5*Xt*G*G,Je=h.thrust?h.thrust({V:G,h:t.p.y,rho:Xt}):a.on?l(a.f).thrust*a.spin:0,Pe=t.assist?b.clamp((O/Math.max(G,1))**2,.22,1):1,ge=t.pitch;if(t.assist&&Math.abs(t.pitch)>=.05){let $=b.degToRad(t.onGround?5:15);ge=t.pitch*b.clamp(2-t.w.z*Math.sign(t.pitch)/$,-.5,1);let j=Math.asin(b.clamp(new d(1,0,0).applyQuaternion(t.q).y,-1,1));t.pitch>0&&t.p.y-h.ground<.15*C*1.6&&(ge=Math.min(ge,t.pitch*b.clamp((bt-b.degToRad(1)-j)/b.degToRad(1.5),-.5,1)))}let to=-ge*b.degToRad(16)*Pe,Io=t.roll*b.degToRad(20)*Pe,Ae=-t.yaw*b.degToRad(22)*Math.max(Pe,.45),eo=1-g.t;h.autoFlap&&(t.flap+=(h.autoFlap(G,eo)-t.flap)*Math.min(1,o*.8));let Yt=t.flap*.8,Re=v.z+v.a*et+v.flap*Yt-v.de*to*.1;Math.abs(et)>v.stall&&(Re=Math.sign(et)*(v.a*v.stall)*Math.max(.35,1-(Math.abs(et)-v.stall)*3)+v.flap*Yt*.5);let Uo=T.z+T.k*Re*Re+T.flap*Yt+T.gear*eo+.4*Math.max(0,Math.abs(et)-v.stall),ce=new d;if(G>.5){let $=P.clone().normalize(),j=new d(0,0,1).cross($).normalize();ce.addScaledVector(j,Pt*u.S*Re),ce.addScaledVector($,-Pt*u.S*Uo),ce.z+=-Pt*u.S*.6*K}ce.x+=Je;let oo=t.w.x*u.b/(2*G),Ie=t.w.y*u.b/(2*G),Ue=t.w.z*u.c/(2*G),Lo=u.m*Ce/Math.max(1,Pt*u.S)-v.flap*Yt;t.trim+=(-x.a*b.clamp(Lo/v.a,0,v.stall*.7)-x.flap*Yt-t.trim)*Math.min(1,o*.8);let Go=t.onGround?0:t.trim,Gt=new d(Pt*u.S*u.b*(V.b*K+V.p*oo+V.da*Io+V.r*Ie),Pt*u.S*u.b*(A.b*-K+A.r*Ie+A.dr*Ae),Pt*u.S*u.c*(x.z+x.a*et+x.q*Ue+x.de*to+x.flap*Yt+Go));if(t.assist&&G>8*tt){let $=new d(0,0,1).applyQuaternion(t.q),j=Math.asin(b.clamp(-$.y,-1,1)),vt=Math.asin(b.clamp(t.v.y/G,-1,1)),Mt=Pt*u.S,ht=Math.abs(t.roll)>=.05;ht&&(t.bankHold=j);let ue=Math.abs(t.bankHold??0)<b.degToRad(12)?0:b.clamp(t.bankHold,-.79,.79);ht?Gt.x+=Mt*u.b*-.2*oo:Gt.x+=u.I.x*6*(.8*(ue-j)-t.w.x);let Bt=u.m*Ce/Math.max(1,Mt*u.S)*(1/Math.max(.45,Math.cos(j))-1)/v.a,Nt=Math.abs(t.pitch)>=.05;(Nt||t.onGround)&&(t.pathHold=b.clamp(vt,0,.26)),Nt?Gt.z+=Mt*u.c*-3*Ue:Gt.z+=Mt*u.c*(-.6*(vt-(t.pathHold??0))-3*Ue-x.a*Bt)+u.I.z*4*(.8*((t.pathHold??0)-vt)-t.w.z),Gt.z+=Mt*u.c*-2.5*Math.max(0,et-.8*v.stall);let qe=-(Ce*Math.tan(b.clamp(j,-1.2,1.2)))/G*Math.cos(j)*u.b/(2*G);Gt.y+=Mt*u.b*(-.03*K-.5*(Ie-qe))}let Le=ce.clone().applyMatrix4(_);Le.y-=u.m*Ce;let no=new d,ye=!1,le=g.t<.05?E:F;for(let $ of le){let j=$.p.clone().applyQuaternion(t.q),vt=j.clone().add(t.p),Mt=ot().heightAt(vt.x,vt.z)-vt.y;if(Mt<=0)continue;Mt>.3*C&&L("contra el terreno"),ye=!0;let ht=t.v.clone().add(new d().copy(t.w).applyQuaternion(t.q).cross(j)),ue=Math.max(0,1250*at*7.2*Mt/C-36*at*7.2*ht.y),de=new d(0,ue,0),Bt=new d(1,0,0).applyQuaternion(t.q).setY(0).normalize(),Nt=new d(0,1,0).cross(Bt),qe=le===F?.5:.02+.5*t.brake,ao=u.m/le.length,De=ht.dot(Bt);de.addScaledVector(Bt,-Math.sign(De)*Math.min(Math.abs(De)*40*at,qe*ue,.5*ao*Math.abs(De)/o));let ro=$.steer?ht.dot(Nt)+Bt.dot(ht)*Ae*.8:ht.dot(Nt),so=Math.min(.9*ue,.5*ao*Math.abs(ro)/o+($.steer?Math.abs(Bt.dot(ht)*Ae)*400*at:0));de.addScaledVector(Nt,-b.clamp(ro*400*at,-so,so)),Le.add(de),no.add(j.clone().cross(de)),le===F&&-ht.y>2.5&&L("aterrizaje de panza demasiado fuerte"),le===E&&-ht.y>4&&L("aterrizaje demasiado fuerte, se rompi\xF3 el tren")}t.v.addScaledVector(Le,o/u.m),t.p.addScaledVector(t.v,o);for(let $ of z){let j=U.copy($).applyQuaternion(t.q).add(t.p),vt=ot().hit(j);if(vt){L(`choque contra ${vt}`);break}if(ot().heightAt(j.x,j.z)-j.y>.03*C){L($.z?"una punta de ala toc\xF3 el suelo":$.x>0?"el morro contra el suelo":"la cola contra el suelo");break}}let Ge=Gt.add(no.applyMatrix4(J)),Bo=new d(u.I.x*t.w.x,u.I.y*t.w.y,u.I.z*t.w.z),Be=t.w.clone().cross(Bo);t.w.x+=(Ge.x-Be.x)/u.I.x*o,t.w.y+=(Ge.y-Be.y)/u.I.y*o,t.w.z+=(Ge.z-Be.z)/u.I.z*o,ye&&t.w.multiplyScalar(.995);let we=t.q.clone().multiply(new he(t.w.x*o*.5,t.w.y*o*.5,t.w.z*o*.5,0));return t.q.x+=we.x,t.q.y+=we.y,t.q.z+=we.z,t.q.w+=we.w,t.q.normalize(),f({roll:t.roll,pitch:t.pitch,yaw:t.yaw,flap:t.flap}),t.onGround=ye,{V:G,alpha:et,onGround:ye,thrust:Je}}let k={V:0,alpha:0,onGround:!0,thrust:0},ut=!1;function Vt(o,w){ut=!0,s=w;for(let H=0;H<8;H++)k=Y(o/8);return k}let Qt=new d(-3.4*C,.9*C,0);function Ft(o){if(t.crashed){ke(`<b>Accidente</b> \xB7 ${t.crashWhy}<br>${y()?"Reinicio":"R"} para volver a la pista`);return}if(!ut){s=(M==null?void 0:M.read())??null;for(let J=0;J<8;J++)k=Y(o/8)}se(o,k),ot().setWind(X,o),e.position.copy(t.p),h.cg&&e.position.sub(U.copy(h.cg).applyQuaternion(t.q)),e.quaternion.copy(t.q);let w=new d(1,0,0).applyQuaternion(t.q),H=new d(0,1,0).applyQuaternion(t.q);if(t.cam==="chase"){let J=(i.aspect<1?2.6:3.4)*C,G=w.clone().multiplyScalar(-J).add(new d(0,J*.27,0));Qt.lerp(G,Math.min(1,o*3)),i.position.copy(t.p).add(Qt),i.up.set(0,1,0),i.lookAt(t.p.clone().addScaledVector(w,2*C).add(new d(0,(y()?-.8:-.5)*C,0)))}else i.position.copy(t.p).addScaledVector(w,h.eye[0]).addScaledVector(H,h.eye[1]),i.up.copy(H),i.lookAt(i.position.clone().addScaledVector(w,10*C).addScaledVector(H,-1.7*C));let S=t.cam==="chase"?null:70;S&&i.fov!==S&&(i.fov=S,i.updateProjectionMatrix()),!S&&t.cam!==Ft.cam&&Ve(),t.cam!==Ft.cam&&Zt(t.cam!=="cockpit"),Ft.cam=t.cam;let D=h.hud?null:l(a.f),mt=Math.max(0,t.p.y-ot().heightAt(t.p.x,t.p.z)),N=k.V*3.6,W=t.v.y,_=k.alpha>v.stall;if(innerWidth<560){ke(`<b>${N.toFixed(0)}</b> km/h \xB7 <b>${mt.toFixed(0)}</b> m \xB7 ${W>=0?"+":""}${W.toFixed(1)} m/s<br>`+(h.hud?h.hud(k,t,!0):a.on?`<b>${Math.round(D.n*a.spin/1e3)}k</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 gas ${(t.throttle*100).toFixed(0)} %`:"MW54 apagada \xB7 Motor para arrancar")+(_?"<br><b>P\xC9RDIDA</b> \xB7 baja el morro":t.brake?"<br>frenos":""));return}ke(`<b>${N.toFixed(0)}</b> km/h \xB7 <b>${mt.toFixed(1)}</b> m \xB7 ${W>=0?"+":""}${W.toFixed(1)} m/s \xB7 \u03B1 ${b.radToDeg(k.alpha).toFixed(0)}\xB0<br>`+(h.hud?h.hud(k,t,!1):`MW54 ${a.on?`<b>${Math.round(D.n*a.spin).toLocaleString("es-ES")}</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 EGT ${Math.round(15+(D.egt-15)*a.heat)} \xB0C`:`apagada (${y()?"Motor":"E"} para arrancar)`} \xB7 gas ${(t.throttle*100).toFixed(0)} %`)+`<br>Viento ${X.length().toFixed(1)} m/s \xB7 Tren ${g.t<.05?"abajo":g.t>.95?"arriba":"en tr\xE1nsito"} \xB7 flaps ${h.autoFlap?"auto ":""}${(t.flap*(h.flapDeg??40)).toFixed(0)}\xB0 \xB7 gir\xF3scopo ${t.assist?"s\xED":"no"}${t.brake?" \xB7 frenos":""}${_?" \xB7 <b>P\xC9RDIDA</b>":""}`)}function Zt(o){for(let w of h.canopy??[])w.visible=o}let Ye="";function ke(o){o!==Ye&&(Ye=o,document.getElementById("hud").innerHTML=o)}function Ve(){i.fov=b.clamp(b.radToDeg(2*Math.atan(Math.tan(b.degToRad(28))/i.aspect)),40,66),i.updateProjectionMatrix()}function Fe(o,w=o){o&&ot(),o&&!Z.visible&&(wt??=pt(),St??=new Oe(r).fromScene(Ht,0,1,2e4,{size:B}).texture,Ut=n.background,n.background=wt,zt=n.environment,dt=n.environmentIntensity,n.environment=St,n.environmentIntensity=.55),!o&&Z.visible&&(n.background=Ut,n.environment=zt,n.environmentIntensity=dt),Z.visible=o,m.visible=w;let H=Math.sqrt(R);n.fog=o?new We(11124692,900*H,(c?4500:6500)*H):null,i.up.set(0,1,0),i.near=o?.004*C:.01,i.far=o?12e3*R:50,o?Ve():(i.fov=32,i.updateProjectionMatrix())}let Ne=!1;function Ao(o=null){if(Ne||Z.visible)return;Ne=!0,ot(),wt??=pt(),St??=new Oe(r).fromScene(Ht,0,1,2e4,{size:B}).texture;let w={bg:n.background,env:n.environment,fog:n.fog,fx:m.visible};n.background=wt,n.environment=St,n.fog=new We(11124692,900,6500),Z.visible=!0,m.visible=!0;let H=r.getRenderTarget();try{r.setRenderTarget(o),r.compileAsync(n,i).catch(()=>{})}finally{r.setRenderTarget(H),Z.visible=!1,m.visible=w.fx,n.background=w.bg,n.environment=w.env,n.fog=w.fog}}return{prewarm:Ao,enter(){Fe(!0),Ot(),M==null||M.reset(0),addEventListener("keydown",Me),addEventListener("keyup",Kt),Qt.set(-3.4*C,.9*C,0)},exit(){Fe(!1),removeEventListener("keydown",Me),removeEventListener("keyup",Kt),st.clear(),Zt(!0),Ft.cam=null,document.fullscreenElement&&document.exitFullscreen().catch(()=>{}),e.position.copy(ie.pos),e.quaternion.copy(ie.quat)},update:Ft,simulate:Vt,endTest(){ut=!1},fit:Ve,showWorld:Fe,home:ie,get terrain(){return ot()},airframe:h,state:t}}var Qe=4;function Ze(n){let r=(c,p)=>{let f=new Float32Array(c*c),g=p;for(let M=0;M<f.length;M++)g=g*1664525+1013904223>>>0,f[M]=g/4294967296;return(M,h)=>{let B=M*c,u=h*c,v=Math.floor(B),T=Math.floor(u),x=B-v,V=u-T;x=x*x*(3-2*x),V=V*V*(3-2*V);let A=(E,z)=>f[(z%c+c)%c*c+(E%c+c)%c];return(A(v,T)*(1-x)+A(v+1,T)*x)*(1-V)+(A(v,T+1)*(1-x)+A(v+1,T+1)*x)*V}},i=[[5,.25],[12,.25],[30,.2],[80,.15],[200,.15]].map(([c,p],f)=>[r(c,7+f*31),p]),e=[r(3,101),r(11,202)],l=new Uint8ClampedArray(n*n*4),a=new Uint8ClampedArray(n*n*4);for(let c=0;c<n;c++)for(let p=0;p<n;p++){let f=p/n,g=c/n,M=0;for(let[V,A]of i)M+=V(f,g)*A;let h=Math.random(),B=h>.985?.12*Math.random():h<.01?-.16*Math.random():(Math.random()-.5)*.04,u=36+(M-.5)*12+B*110,v=(c*n+p)*4;l[v]=u,l[v+1]=u+2,l[v+2]=u+5,l[v+3]=255;let x=160+(.5*e[0](f,g)+.5*e[1](f,g)-.5)*60+Math.abs(B)*300;a[v]=a[v+1]=a[v+2]=x,a[v+3]=255}return{c:l,r:a}}function Jo(n,r){let i=[["#24262a"],["#a0a0a0"]].map(([a])=>{let c=document.createElement("canvas");c.width=c.height=r;let p=c.getContext("2d");return p.fillStyle=a,p.fillRect(0,0,r,r),c}),e=i.map(a=>{let c=new It(a);return c.wrapS=c.wrapT=xe,c.anisotropy=n.capabilities.getMaxAnisotropy(),c});e[0].colorSpace=qt;let l=({c:a,r:c})=>{[a,c].forEach((p,f)=>{i[f].getContext("2d").putImageData(new ImageData(p,r,r),0,0),e[f].needsUpdate=!0})};try{let a=`onmessage = (e) => { const o = (${Ze})(e.data); postMessage(o, [o.c.buffer, o.r.buffer]); close(); };`,c=URL.createObjectURL(new Blob([a],{type:"text/javascript"})),p=new Worker(c);p.onmessage=f=>{l(f.data),URL.revokeObjectURL(c)},p.onerror=f=>{f.preventDefault(),URL.revokeObjectURL(c),l(Ze(r))},p.postMessage(r)}catch{l(Ze(r))}return e}function tn(n,r,i){n.onBeforeCompile=e=>{e.uniforms.uFade={value:new Eo(r,i)},e.uniforms.uBg={value:new it(855826)},e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;
uniform vec2 uFade;
uniform vec3 uBg;`).replace("#include <tonemapping_fragment>",`gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(uFade.x, uFade.y, length(vFloor)));
#include <tonemapping_fragment>`)}}function en(n,{W:r,D:i,box:e,dash:l,stops:a,stop:c}){let p=Math.min(512,2600/r),f=document.createElement("canvas");f.width=r*p,f.height=i*p;let g=f.getContext("2d"),M=E=>(E+r/2)*p,h=E=>(E+i/2)*p,B="#d9a93a";g.fillStyle=B;for(let[E,z]of[[e.x0,1],[e.x1,-1]])for(let[F,R]of[[e.z0,1],[e.z1,-1]])g.fillRect(Math.min(M(E),M(E+z*e.arm)),Math.min(h(F),h(F+R*e.w)),e.arm*p,e.w*p),g.fillRect(Math.min(M(E),M(E+z*e.w)),Math.min(h(F),h(F+R*e.arm)),e.w*p,e.arm*p);let[u,v,T]=l;for(let E=e.x0+v/2;E<e.x1-1.5*v;E+=v)g.fillRect(M(E),h(-T/2),u*p,T*p);let x=v*.7;g.beginPath(),g.moveTo(M(e.x1-x*.3),h(0)),g.lineTo(M(e.x1-x),h(-x*.28)),g.lineTo(M(e.x1-x),h(x*.28)),g.closePath(),g.fill(),g.fillStyle="#e6e2d6";for(let[E,z]of a)g.fillRect(M(E-c[0]*2.3),h(z-c[1]/2),c[0]*p,c[1]*p);g.globalCompositeOperation="destination-out";for(let E=0;E<14e3;E++)g.fillStyle=`rgba(0,0,0,${Math.random()*.6})`,g.fillRect(Math.random()*f.width,Math.random()*f.height,1+Math.random(),1+Math.random());let V=new It(f);V.colorSpace=qt,V.anisotropy=n.capabilities.getMaxAnisotropy();let A=new Q(new Tt(r,i),new ft({map:V,transparent:!0,roughness:.5,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));return A.rotation.x=-Math.PI/2,A.receiveShadow=!0,A}function on({w:n,d:r,x:i}){let e=document.createElement("canvas");e.width=e.height=256;let l=e.getContext("2d"),a=l.createRadialGradient(128,128,0,128,128,128);a.addColorStop(0,"rgba(0,0,0,0.55)"),a.addColorStop(.5,"rgba(0,0,0,0.22)"),a.addColorStop(1,"rgba(0,0,0,0)"),l.fillStyle=a,l.fillRect(0,0,256,256);let c=new Q(new Tt(n,r),new vo({map:new It(e),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));return c.rotation.x=-Math.PI/2,c.position.x=i,c}function hn(n,{y:r,fade:i,stand:e,ao:l,res:a=2048}){let[c,p]=Jo(n,a),f=Math.ceil(i[1]*2.2/Qe);for(let B of[c,p])B.repeat.set(f,f);let g=new ft({map:c,roughnessMap:p,roughness:.7,metalness:0,envMapIntensity:.35});tn(g,i[0],i[1]);let M=new At,h=new Q(new Tt(Qe*f,Qe*f),g);return h.rotation.x=-Math.PI/2,h.receiveShadow=!0,M.add(h,en(n,e),on(l)),M.position.y=r,M}var ve=64;function Xe(n,r){for(let l=0;l<n.length-1;l++){let[a,c,p]=n[l],[f,g,M]=n[l+1];if(r<=f){let h=(r-a)/Math.max(1e-6,f-a),B=p+(M-p)*h;return c.map((u,v)=>(u+(g[v]-u)*h)*B)}}let[,i,e]=n[n.length-1];return i.map(l=>l*e)}function pn(n,r,{steps:i=40}={}){var M,h,B;let e=new Float32Array(ve*2*4),l=new To(e,ve,2,po,ho);l.magFilter=l.minFilter=uo,l.wrapS=l.wrapT=lo;let a={uTime:{value:0},uIntensity:{value:0},uReach:{value:1},uDiamond:{value:0},uSpacing:{value:((M=r.diamonds)==null?void 0:M.spacing)??.1},uCount:{value:((h=r.diamonds)==null?void 0:h.count)??6},uDiaColor:{value:new it(...((B=r.diamonds)==null?void 0:B.color)??[1,.85,.6])},uGrad:{value:l},uTurb:{value:r.turbulence??1}},c=new He({uniforms:a,transparent:!0,depthWrite:!1,blending:co,side:Te,defines:{STEPS:i},vertexShader:`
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
      }`}),p=[],f={};function g(u){let v=Object.keys(r.modes);for(let T=0;T<2;T++)for(let x=0;x<ve;x++){let V=x/(ve-1),A=[0,0,0];for(let E of v){if(!u[E])continue;let z=Xe(r.modes[E][T?"edge":"core"],V);for(let F=0;F<3;F++)A[F]+=z[F]*u[E]}e.set([A[0],A[1],A[2],1],(T*ve+x)*4)}l.needsUpdate=!0}return{add(u,v,{length:T,r:x,h:V=1,w:A=1,light:E=!0}){let z=new Jt(1,2,2);z.translate(-.5,0,0);let F=new Q(z,c);F.position.copy(v),F.scale.set(T,x*V,x*A),F.frustumCulled=!1,F.userData.noAO=!0,F.visible=!1,u.add(F);let R=null;return E&&r.light&&(R=new Co(16755302,0,r.light.distance,2),R.position.copy(v).add(new d(-T*.12,0,0)),u.add(R)),p.push({mesh:F,lamp:R}),F},update({w:u,level:v,optimal:T,reach:x=1,time:V,visible:A}){Object.keys(u).some(R=>Math.abs((f[R]??0)-u[R])>.01)&&(f={...u},g(f)),a.uTime.value=V,a.uIntensity.value=v*(r.brightness??1),a.uDiamond.value=T,a.uReach.value=x;let E=Xe(Object.values(r.modes)[0].core,.1),z=[0,0,0];for(let[R,C]of Object.entries(f)){if(!C)continue;let O=Xe(r.modes[R].core,.15);z=z.map((tt,at)=>tt+O[at]*C)}let F=Math.max(...z,.001);for(let R of p)R.mesh.visible=A&&v>.01,R.lamp&&(R.lamp.visible=R.mesh.visible,R.lamp.color.setRGB(z[0]/F,z[1]/F,z[2]/F),R.lamp.intensity=r.light.intensity*v*Math.min(1,F/2)*(.92+.08*Math.sin(V*37+E[0])))}}}export{ln as a,un as b,hn as c,pn as d};
