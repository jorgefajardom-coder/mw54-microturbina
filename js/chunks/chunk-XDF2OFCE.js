import{B as fo,Ba as bo,Ea as ze,F as po,G as Eo,Ga as Oe,Ha as Ho,I as mo,Ia as So,Ma as Ut,Oa as zo,Pa as pe,Q as Wt,Qa as Co,Sa as ko,Ta as St,U as b,V as Mo,W as fe,Wa as mt,X as d,Za as Ee,aa as vo,da as He,e as xe,f as lo,fa as ut,h as uo,ha as go,ja as jt,jb as Vo,ka as yo,la as We,ma as Z,na as oe,oa as wo,pa as Se,sa as Ro,ta as To,tb as _e,ua as It,v as be,va as je,w as ho,wa as xo}from"./chunk-5FCEOBAF.js";var me=class n extends Z{constructor(){let r=n.SkyShader,i=new Se({name:r.name,uniforms:wo.clone(r.uniforms),vertexShader:r.vertexShader,fragmentShader:r.fragmentShader,side:xe,depthWrite:!1});super(new oe(1,1,1),i),this.isSky=!0}};me.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new d},up:{value:new d(0,1,0)}},vertexShader:`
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

		}`};var{smoothstep:zt,clamp:Fo}=b,Me=12e3,ne={x:120,z:60,rx:750,rz:600},st={x:-480,z:680,r:170},ae=(n,r)=>{let i=Math.sin(n*127.1+r*311.7)*43758.5453;return i-Math.floor(i)};function Ao(n,r){let i=Math.floor(n),e=Math.floor(r),l=n-i,a=r-e;l=l*l*(3-2*l),a=a*a*(3-2*a);let c=ae(i,e),E=ae(i+1,e),p=ae(i,e+1),v=ae(i+1,e+1);return c+(E-c)*l+(p-c)*a+(c-E-p+v)*l*a}function Ce(n,r,i=5){let e=0,l=.5;for(let a=0;a<i;a++)e+=l*Ao(n,r),n*=2.03,r*=2.03,l*=.5;return e}var $o=(n,r)=>{let i=0,e=.5;for(let l=0;l<5;l++)i+=e*(1-Math.abs(Ao(n,r)*2-1))**2,n*=2.1,r*=2.1,e*=.5;return i},Ke=(n,r)=>Math.hypot((n-ne.x)/ne.rx,(r-ne.z)/ne.rz);function Po(n,r){let i=Ke(n,r),e=Math.max(zt(Math.abs(r),70,140),zt(Math.abs(n-120),260,340)),l=(Ce(n/260,r/260,3)-.5)*3*e;return l+=zt(i,1,1.7)*(Ce(n/520+7,r/520+3)*110-15),l+=zt(i,2.1,3.4)*$o(n/1400,r/1400)*520,l}function Wo(n,r){let i=(n-st.x)**2+(r-st.z)**2;return Po(n,r)-26*Math.exp(-i/(st.r*st.r))}function Io({lite:n,scale:r=1,vscale:i=r}){let e=r,l=i,a=Math.min(r,2.5),c=Math.min(r,1.6),E=new It,p=n?160:240,v=new St(Me,Me,p,p);v.rotateX(-Math.PI/2);let g=v.attributes.position,f=new Float32Array((p+1)*(p+1));for(let s=0;s<g.count;s++){let w=Wo(g.getX(s),g.getZ(s));g.setY(s,w),f[s]=w}v.computeVertexNormals();let q=Po(st.x,st.z)-7,u=[[.64,.58,.34],[.25,.37,.16],[.42,.33,.22],[.44,.56,.27],[.55,.52,.3]],M=new Float32Array(g.count*3),T=new ut,x=new ut(.22,.37,.13),V=new ut(.32,.46,.17),P=new ut(.42,.39,.35),m=new ut(.92,.94,.96),C=new ut(.62,.57,.44),F=v.attributes.normal;for(let s=0;s<g.count;s++){let w=g.getX(s),L=g.getZ(s),B=g.getY(s);T.copy(x).lerp(V,Ce(w/90,L/90,3));let A=Ke(w,L),tt=ae(Math.floor(w/160)+.5,Math.floor(L/160)+.5);A<1.5&&tt<.55*(1-zt(A,1,1.5))&&Math.abs(L)>80&&T.setRGB(...u[Math.floor(ae(Math.floor(w/160),Math.floor(L/160)+9)*u.length)]),Math.abs(L)<70&&Math.abs(w-120)<300&&T.lerp(new ut(.4,.53,.26),.6);let k=1-F.getY(s);T.lerp(P,zt(k,.12,.3)),T.lerp(m,zt(B,300,380)*(1-zt(k,.3,.5))),B<q+1.5&&Math.hypot(w-st.x,L-st.z)<st.r*1.8&&T.lerp(C,.7),M.set([T.r,T.g,T.b],s*3)}v.setAttribute("color",new jt(M,3));let y=document.createElement("canvas");y.width=y.height=256;let z=y.getContext("2d");z.fillStyle="#d8d8d8",z.fillRect(0,0,256,256);for(let s=0;s<9e3;s++){let w=150+Math.random()*105;z.fillStyle=`rgb(${w},${w},${w})`,z.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*2,1+Math.random()*3)}let W=new Ut(y);W.wrapS=W.wrapT=be,W.colorSpace=Wt,W.anisotropy=n?2:8;let Y=v.attributes.uv;for(let s=0;s<Y.count;s++)Y.setXY(s,g.getX(s)/24,g.getZ(s)/24);let ct=new Z(v,new Ee({vertexColors:!0,map:W}));ct.scale.set(e,l,e),ct.receiveShadow=!0,E.add(ct);let ht=new Z(new zo(st.r*2.2,48),new mt({color:2902622,roughness:.08,metalness:.2,transparent:!0,opacity:.88}));ht.rotation.x=-Math.PI/2,ht.position.set(st.x*e,q*l,st.z*e),ht.scale.set(e,e,1),E.add(ht);let Rt=Me/p;function Ct(s,w){return l*X(s/e,w/e)}function X(s,w){let L=Fo((s+Me/2)/Rt,0,p-1e-6),B=Fo((w+Me/2)/Rt,0,p-1e-6),A=Math.floor(L),tt=Math.floor(B),k=L-A,pt=B-tt,At=f[tt*(p+1)+A],Xt=f[tt*(p+1)+A+1],qt=f[(tt+1)*(p+1)+A],Ht=f[(tt+1)*(p+1)+A+1];return k+pt<1?At+(Xt-At)*k+(qt-At)*pt:Ht+(qt-Ht)*(1-k)+(Xt-Ht)*(1-pt)}let I=25*e,Tt=new Map,rt=[],xt=(s,w)=>`${Math.floor(s/I)},${Math.floor(w/I)}`;function Lt(s){let w=xt(s.x,s.z);Tt.has(w)||Tt.set(w,[]),Tt.get(w).push(s)}function kt(s){for(let B of rt)if(s.x>B.x0&&s.x<B.x1&&s.z>B.z0&&s.z<B.z1&&s.y<B.top)return B.name;let w=Math.floor(s.x/I),L=Math.floor(s.z/I);for(let B=-1;B<=1;B++)for(let A=-1;A<=1;A++){let tt=Tt.get(`${w+B},${L+A}`);if(tt){for(let k of tt)if(s.y>k.y0&&s.y<k.top&&(s.x-k.x)**2+(s.z-k.z)**2<k.r*k.r)return k.name}}return null}let dt=new Ee({color:7171176}),Mt=(s,w,L,B)=>{let A=new Z(new St(s*(s>200?e:a),w*a),dt);A.rotation.x=-Math.PI/2,A.position.set(L*e,.02,B*a),A.receiveShadow=!0,E.add(A)};Mt(300,7,120,-28),Mt(8,22,20,-14),Mt(8,22,220,-14),Mt(110,34,120,-56);let Gt=new mt({color:9080724,roughness:.6,metalness:.3}),Vt=new mt({color:5988455,roughness:.5,metalness:.4});for(let s of[90,150]){let w=new Z(new oe(26*a,6*a,18*a),Gt);w.position.set(s*e,3*a,-84*a);let L=new Z(new pe(9*a,9*a,26*a,20,1,!1,0,Math.PI),Vt);L.rotation.z=Math.PI/2,L.position.set(s*e,6*a,-84*a),L.scale.set(.45,1,1),w.castShadow=L.castShadow=!0,rt.push({name:"un hangar",x0:s*e-13*a,x1:s*e+13*a,z0:-93*a,z1:-75*a,top:10*a}),E.add(w,L)}let bt=new Z(new pe(.06,.08,6,6),new mt({color:14540253}));bt.position.set(60*e,3*a,-22*a),bt.scale.setScalar(a),Lt({name:"el m\xE1stil de la manga",x:60*e,z:-22*a,y0:0,top:6.2*a,r:.2*a}),E.add(bt);let ft=new It;ft.position.set(60*e,5.9*a,-22*a),ft.scale.setScalar(a);let at=new pe(.35,.16,2.6,12,5,!0);at.rotateZ(-Math.PI/2),at.translate(1.3,0,0);let it=[],Bt=at.attributes.position;for(let s=0;s<Bt.count;s++){let w=Math.floor(Bt.getX(s)/.52)%2;it.push(...w?[.95,.95,.95]:[1,.45,.12])}at.setAttribute("color",new yo(it,3));let Ot=new Z(at,new mt({vertexColors:!0,side:lo,roughness:.8}));ft.add(Ot),E.add(ft);let h=0;function U(s,w=1/60){let L=Math.hypot(s.x,s.z);h+=w,ft.rotation.y=Math.atan2(-s.z,s.x)+Math.sin(h*3.1)*.05,ft.rotation.z=-(1-zt(L,.5,7))*1.2+Math.sin(h*4.3)*.03}let K=n?700:2200,N=new pe(.25,.4,3,5);N.translate(0,1.5,0);let Ft=new Co(2.4,8,7);Ft.translate(0,6.5,0);let re=new ko(3,0);re.translate(0,5,0);let se=new Ee({flatShading:!0}),ie=new ze(N,new Ee({color:4863526}),K),J=new ze(Ft,se,K),_t=new ze(re,se,K),Kt=new He,t=new fe,lt=new d,ce=new d,Qt=0,vt=0,Zt=0,ye=0,Yt=new ut;for(;Qt<K&&ye++<K*40;){let s=ne.x+(Math.random()*2-1)*3e3,w=ne.z+(Math.random()*2-1)*2600,L=Ke(s,w);if(Math.abs(w)<110&&Math.abs(s-120)<360||Math.hypot(s-st.x,w-st.z)<st.r*1.1||Ce(s/400+31,w/400+17,3)<(L<1?.56:.44)&&Math.random()>.04)continue;let A=X(s,w);if(A>330||A<q+1)continue;let tt=A*l,k=A>60||L>1.2&&Math.random()<.7,pt=(.7+Math.random()*.8)*c,At=pt*(.9+Math.random()*.4);t.setFromAxisAngle(new d(0,1,0),Math.random()*Math.PI*2),Kt.compose(ce.set(s*e,tt-.3,w*e),t,lt.set(pt,At,pt)),Lt({name:"un \xE1rbol",x:s*e,z:w*e,y0:tt-.3,top:tt-.3+(k?10.5:8)*At,r:(k?1.5:2.3)*pt}),ie.setMatrixAt(Qt++,Kt),Yt.setHSL(k?.3+Math.random()*.04:.22+Math.random()*.08,.45,k?.16+Math.random()*.06:.22+Math.random()*.08),k?(J.setMatrixAt(vt,Kt),J.setColorAt(vt++,Yt)):(_t.setMatrixAt(Zt,Kt),_t.setColorAt(Zt++,Yt))}ie.count=Qt,J.count=vt,_t.count=Zt;for(let s of[ie,J,_t])s.castShadow=!n,s.instanceMatrix.needsUpdate=!0,s.instanceColor&&(s.instanceColor.needsUpdate=!0),E.add(s);return{group:E,heightAt:Ct,setWind:U,hit:kt,scale:e,side:a}}var jo=1.225,ve=9.81,Oo={m:7.2,S:.34,b:1.34,c:.28,I:new d(.28,.85,.62)},_o={a:4.6,z:0,flap:.55,de:.35,stall:b.degToRad(15)},Ko={z:.028,k:.065,flap:.05,gear:.018},Qo={z:0,a:-.9,q:-14,de:-1.15,flap:-.06},Zo={b:-.08,p:-.48,da:.2,r:.08},Yo={b:.13,r:-.18,dr:-.09},Xo=[{p:new d(.6,-.18,0),steer:!0},{p:new d(-.04,-.18,.238)},{p:new d(-.04,-.18,-.238)}],No=[[.78,-.025,0],[-.796,-.045,0],[-.68,-.07,0],[-.54,-.066,0],[-.72,.39,0],[-.12,.04,.67],[-.12,.04,-.67],[.2,.19,0]].map(n=>new d(...n)),Jo=[[.5,-.07,0],[-.3,-.13,0],[-.04,-.045,.24],[-.04,-.045,-.24]].map(n=>({p:new d(...n)})),tn={AC:Oo,CL:_o,CD:Ko,CM:Qo,CR:Zo,CN:Yo,WHEELS:Xo,SKIN:No,BELLY:Jo,world:1,size:1,vref:22,ground:.185,eye:[.406,.1],tips:[new d(-.12,.04,.67),new d(-.12,.04,-.67)]};function hn({model:n,parts:r,S:i,m:e,AR:l,e:a,cd0:c,vref:E,eye:p,canopy:v=[],thrust:g,hud:f,world:q=10,flapDeg:u,autoFlap:M=!1}){let T=Math.sqrt(l*i),x=i/T;n.updateMatrixWorld(!0);let V=n.matrixWorld.clone().invert(),P=h=>new vo().setFromObject(h).applyMatrix4(V),m=P(n),C=m.max.x-m.min.x,y=r.filter(h=>/tren|gear|rueda|wheel/i.test(h.data.part+" "+(h.data.label??""))).map(h=>P(h.obj)).filter(h=>isFinite(h.min.y)).map(h=>({p:new d((h.min.x+h.max.x)/2,h.min.y,(h.min.z+h.max.z)/2)}));if(y.length<3){let h=m.min.y;y=[{p:new d(m.min.x+.78*C,h,0)},{p:new d(m.min.x+.38*C,h,.12*T)},{p:new d(m.min.x+.38*C,h,-.12*T)}]}y.sort((h,U)=>U.p.x-h.p.x),y[0].steer=!0;let z=y.slice(1).reduce((h,U)=>h+U.p.x,0)/(y.length-1),W=new d(z+.1*(y[0].p.x-z),(m.min.y+m.max.y)/2,0);for(let h of y)h.p.sub(W);let Y=Math.min(...y.map(h=>h.p.y)),ct=-Y+.02,ht=new d,Rt=new d,Ct=-1/0,X=1/0,I=new d;n.traverse(h=>{if(!h.isMesh)return;let U=h.geometry.attributes.position,K=V.clone().multiply(h.matrixWorld);for(let N=0;N<U.count;N+=7)I.fromBufferAttribute(U,N).applyMatrix4(K),I.z>Ct&&(Ct=I.z,ht.copy(I)),I.z<X&&(X=I.z,Rt.copy(I))});let Tt=new Set;for(let h of v)h.traverse(U=>Tt.add(U));let rt=-1/0;n.traverse(h=>{if(!h.isMesh||Tt.has(h))return;let U=h.geometry.attributes.position,K=V.clone().multiply(h.matrixWorld);for(let N=0;N<U.count;N+=3)I.fromBufferAttribute(U,N).applyMatrix4(K),Math.abs(I.x-p[0])<.4&&Math.abs(I.z)<.35&&I.y>rt&&(rt=I.y)});let xt=Math.max(p[1],rt+.15),Lt=new Set;for(let h of r)/tren|gear|rueda|wheel/i.test(h.data.part+" "+(h.data.label??""))&&h.obj.traverse(U=>Lt.add(U));let kt=Y+W.y,dt=null,Mt=1/0;n.traverse(h=>{if(!h.isMesh||!h.visible||Lt.has(h))return;let U=h.geometry.attributes.position,K=V.clone().multiply(h.matrixWorld);for(let N=0;N<U.count;N++){if(I.fromBufferAttribute(U,N).applyMatrix4(K),I.x>z-.05*C)continue;let Ft=Math.atan2(I.y-kt,z-I.x);Ft<Mt&&(Mt=Ft,dt=I.clone())}}),ht.sub(W),Rt.sub(W),m.min.sub(W),m.max.sub(W);let Gt=[new d(m.max.x,(m.min.y+m.max.y)/2-.1*(m.max.y-m.min.y),0),new d(m.min.x,Y+.35*(m.max.y-Y),0),new d(m.min.x+.1*C,m.max.y,0),ht.clone(),Rt.clone()];if(dt)for(let h of[1,-1])Gt.push(Object.assign(new d(dt.x,dt.y,h*Math.abs(dt.z)).sub(W),{tail:!0}));let Vt=[[.75,0],[.3,0],[.45,.25],[.45,-.25]].map(([h,U])=>({p:new d(m.min.x+h*C,Y+.15*(m.max.y-Y),U*T*.5)})),bt=2*Math.PI*l/(2+Math.sqrt(l*l+4)),ft=b.degToRad(l<3?24:16),at=Math.sqrt(2*e*9.81/(1.225*i*(bt*ft+.35*.4))),it=(y[0].p.x-y[1].p.x)*.1,Bt=2.5*e*9.81*it/(.5*1.225*E*E*i*x*b.degToRad(16)),Ot=(h,U)=>{let K=b.clamp((h-2*at)/(.6*at),0,1);return .5*U*(1-K*K*(3-2*K))};return{AC:{m:e,S:i,b:T,c:x,I:new d(e*(.22*T)**2,e*(.32*C)**2,e*(.3*C)**2)},CL:{a:bt,z:.02,flap:.35,de:.3,stall:ft},CD:{z:c,k:1/(Math.PI*a*l),flap:.04,gear:.015},CM:{z:0,a:-.55,q:-10,de:-Math.max(.8,Bt),flap:-.04},CR:{b:-.06,p:-.4,da:.12,r:.06},CN:{b:.1,r:-.15,dr:-.07},WHEELS:y,SKIN:Gt,BELLY:Vt,world:q,size:C/1.6,vref:E,ground:ct,eye:[p[0]-W.x,xt-W.y],canopy:v,tips:[ht,Rt],thrust:g,hud:f,cg:W,flapDeg:u,autoFlap:M?Ot:null}}function dn({scene:n,renderer:r,camera:i,model:e,op:l,motor:a,lite:c,setGear:E,setSurfaces:p,gearState:v,pad:g,airframe:f=tn,envSize:q=128}){let{AC:u,CL:M,CD:T,CM:x,CR:V,CN:P,WHEELS:m,SKIN:C,BELLY:F}=f,y=f.world,z=f.size,W=f.vref,Y=W/22,ct=u.m/7.2,ht=Math.min(...m.map(o=>o.p.x)),Rt=Math.min(...m.map(o=>o.p.y)),Ct=b.degToRad(20);for(let o of C)o.x<ht-.05*z&&(Ct=Math.min(Ct,Math.atan2(o.y-Rt,ht-o.x)));let X=new It;X.visible=!1,n.add(X);let I=null;function Tt(){I=Io({lite:c,scale:y,vscale:y>1?3:1}),X.add(I.group);let o=document.createElement("canvas");o.width=256,o.height=4096;let R=o.getContext("2d");R.fillStyle="#2b2c2e",R.fillRect(0,0,256,4096);for(let D=0;D<4e3;D++)R.fillStyle=`rgba(255,255,255,${Math.random()*.04})`,R.fillRect(Math.random()*256,Math.random()*4096,2,2);R.fillStyle="#e8e6e0";for(let D=300;D<3800;D+=160)R.fillRect(124,D,8,80);R.fillRect(8,0,6,4096),R.fillRect(242,0,6,4096);for(let D=0;D<8;D++)R.fillRect(24+D*26,60,14,160),R.fillRect(24+D*26,3876,14,160);let H=new Ut(o);H.colorSpace=Wt,H.anisotropy=c?2:8;let S=new Z(new St(14*I.side*(y>1?1.3:1),320*y),new mt({map:H,roughness:.85,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-4}));return S.rotation.x=-Math.PI/2,S.rotation.z=Math.PI/2,S.position.set(120*y,.002,0),S.receiveShadow=!0,X.add(S),I}let rt=()=>I??Tt(),xt=new me;xt.scale.setScalar(1e4);let Lt=new d().setFromSphericalCoords(1,b.degToRad(60),b.degToRad(160));Object.assign(xt.material.uniforms.sunPosition.value,Lt),xt.material.uniforms.turbidity.value=4,xt.material.uniforms.rayleigh.value=1.4;let kt=new xo;kt.add(xt);let dt=null;function Mt(){let o=new To(c?256:512,{type:Eo});return new Ro(1,2e4,o).update(r,kt),o.texture}let Gt=null,Vt=null,bt=null,ft=1,at=new It;X.add(at);let it=70,Bt=f.tips,Ot=Bt.map(()=>{let o=new We;o.setAttribute("position",new jt(new Float32Array(it*3),3)),o.setAttribute("color",new jt(new Float32Array(it*4),4));let R=new Ho(o,new Oe({vertexColors:!0,transparent:!0,depthWrite:!1}));return R.frustumCulled=!1,at.add(R),{geo:o,n:0}}),h=c?70:160,U=new We,K=new Float32Array(h*6),N=new Float32Array(h*8);U.setAttribute("position",new jt(K,3)),U.setAttribute("color",new jt(N,4));let Ft=new So(U,new Oe({vertexColors:!0,transparent:!0,depthWrite:!1}));Ft.frustumCulled=!1,at.add(Ft);let re=Array.from({length:h},()=>({p:new d,seed:Math.random()}));function se(o,R){let H=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0).applyQuaternion(t.q),S=new d(0,1,0).cross(H).normalize(),D=H.clone().cross(S).normalize(),gt=(.5+Math.random()*2.2)*z,et=Math.random()*Math.PI*2;o.p.copy(t.p).addScaledVector(H,(R?6+Math.random()*10:(Math.random()-.3)*16)*z).addScaledVector(S,Math.cos(et)*gt).addScaledVector(D,Math.sin(et)*gt*.7)}function ie(o,R){let H=b.smoothstep(R.V,6*Y,30*Y),S=R.onGround?0:H*b.clamp(.25+R.alpha*5,0,1);Bt.forEach((et,j)=>{let _=Ot[j],ot=_.geo.attributes.position.array,G=_.geo.attributes.color.array;ot.copyWithin(3,0,(it-1)*3),G.copyWithin(4,0,(it-1)*4);let nt=et.clone().applyQuaternion(t.q).add(t.p);ot.set([nt.x,nt.y,nt.z],0),G.set([1,1,1,S*.75],0),_.n=Math.min(it,_.n+1);for(let Q=0;Q<it;Q++)G[Q*4+3]*=Q===0?1:.985;for(let Q=0;Q<it;Q++){let Nt=Q*3;ot[Nt]+=J.x*o,ot[Nt+1]+=(J.y-.15)*o,ot[Nt+2]+=J.z*o}if(_.n<it)for(let Q=_.n;Q<it;Q++)ot.copyWithin(Q*3,(_.n-1)*3,_.n*3),G[Q*4+3]=0;_.geo.attributes.position.needsUpdate=_.geo.attributes.color.needsUpdate=!0});let D=J.clone().sub(t.v),gt=t.v.lengthSq()>1?t.v.clone().normalize():new d(1,0,0);for(let et=0;et<h;et++){let j=re[et];j.p.addScaledVector(J,o);let _=j.p.clone().sub(t.p);(_.dot(gt)<-10*z||_.length()>20*z)&&se(j,!0);let ot=1-b.smoothstep(j.p.distanceTo(t.p),1.5*z,9*z),G=H*ot*(.25+.35*j.seed),nt=j.p.clone().addScaledVector(D,-.05);K.set([j.p.x,j.p.y,j.p.z,nt.x,nt.y,nt.z],et*6),N.set([.9,.95,1,G,.9,.95,1,0],et*8)}U.attributes.position.needsUpdate=U.attributes.color.needsUpdate=!0}let J=new d,_t=new d(-1.6,0,.2);function Kt(o,R){let H=.6+.4*Math.sin(o*.37)*Math.sin(o*.11+1.3),S=b.clamp(R/25,.1,1)*.55;J.copy(_t).multiplyScalar(H),J.x+=S*(Math.sin(o*1.7)+.5*Math.sin(o*4.3+2)),J.y+=S*.6*(Math.sin(o*2.1+.7)+.5*Math.sin(o*5.9)),J.z+=S*(Math.sin(o*1.3+4)+.5*Math.sin(o*3.7+1))}let t={p:new d,v:new d,q:new fe,w:new d,throttle:0,roll:0,pitch:0,yaw:0,flap:.5,brake:0,gearUp:!1,crashed:!1,cam:"chase",t:0,assist:!0},lt=new Set,ce={pos:e.position.clone(),quat:e.quaternion.clone()};function Qt(){t.p.set(y>1?-34*y:0,f.ground,0),t.v.set(0,0,0),t.q.identity(),t.w.set(0,0,0),t.throttle=0,t.flap=.5,t.gearUp=!1,t.onGround=!0,t.hold=0,t.bankHold=0,t.trim=0,t.pitch=t.roll=t.yaw=0,t.brake=0,t.pathHold=0,t.wow=1,t.crashed=!1,t.crashWhy="",v.target=0,v.t=0;for(let o of Ot)o.n=0;for(let o of re)se(o,!1)}let vt={gear(){!t.onGround&&t.p.y>f.ground+1.3*Math.max(1,y*.4)&&(t.gearUp=!t.gearUp,v.target=t.gearUp?1:0)},flap(){f.autoFlap||(t.flap=t.flap>.6?0:t.flap+.5)},cam(){t.cam=t.cam==="chase"?"cockpit":"chase"},reset:Qt,engine(){a.on=!a.on},assist(){t.assist=!t.assist}},Zt=o=>R=>{let H=R.key.toLowerCase();o&&!R.repeat&&(H==="g"&&vt.gear(),H==="f"&&vt.flap(),H==="c"&&vt.cam(),H==="r"&&vt.reset(),H==="e"&&vt.engine(),H==="t"&&vt.assist()),["w","s","a","d","q","e","shift","control","b","arrowup","arrowdown"," "].includes(H)&&R.preventDefault(),o?lt.add(H):lt.delete(H)},ye=Zt(!0),Yt=Zt(!1),s=null,w=()=>!!(g!=null&&g.touch),L=new d;function B(o){t.crashed||(t.crashed=!0,t.crashWhy=o,t.v.set(0,0,0),t.w.set(0,0,0))}let A=new d;function tt(o){if(t.crashed)return k;let R=($,O)=>(lt.has($)?1:0)-(lt.has(O)?1:0),H=$=>Math.max(-1,Math.min(1,$)),S=s;t.pitch+=(H(R("s","w")+((S==null?void 0:S.pitch)??0))-t.pitch)*Math.min(1,o*6),t.roll+=(H(R("d","a")+((S==null?void 0:S.roll)??0))-t.roll)*Math.min(1,o*7);let D=H(R("z","x")+((S==null?void 0:S.yaw)??0)),gt=new d(1,0,0).applyQuaternion(t.q),et=Math.atan2(gt.z,gt.x),j=t.v.length();if(!t.onGround||Math.abs(D)>.02||j<1||j>25*Y)t.hold=et;else if(t.assist){let $=b.clamp(10*Y/j,.4,1);D=b.clamp(Math.atan2(Math.sin(et-t.hold),Math.cos(et-t.hold))*6+t.w.y*.4,-$,$)}t.yaw+=(D-t.yaw)*Math.min(1,o*5),(lt.has("shift")||lt.has("arrowup"))&&(t.throttle=Math.min(1,t.throttle+o*.5)),(lt.has("control")||lt.has("arrowdown"))&&(t.throttle=Math.max(0,t.throttle-o*.5)),(S==null?void 0:S.throttle)!=null&&(t.throttle=S.throttle),S!=null&&S.throttleRate&&(t.throttle=Math.min(1,Math.max(0,t.throttle+S.throttleRate*o*.6))),t.brake=lt.has("b")||lt.has(" ")?1:0,a.target=t.throttle;let _=new He().makeRotationFromQuaternion(t.q),ot=_.clone().transpose();t.t+=o,Kt(t.t,t.p.y),A.copy(t.v).sub(J).applyMatrix4(ot);let G=Math.max(.01,A.length()),nt=Math.atan2(-A.y,A.x),Q=Math.asin(b.clamp(A.z/G,-1,1)),Nt=jo*Math.pow(Math.max(.05,1-22558e-9*Math.max(0,t.p.y)),4.2559),Pt=.5*Nt*G*G,Ae=f.thrust?f.thrust({V:G,h:t.p.y,rho:Nt}):a.on?l(a.f).thrust*a.spin:0,Pe=t.assist?b.clamp((W/Math.max(G,1))**2,.22,1):1,we=t.pitch;if(t.assist&&Math.abs(t.pitch)>=.05){let $=b.degToRad(t.onGround?5:15);we=t.pitch*b.clamp(2-t.w.z*Math.sign(t.pitch)/$,-.5,1);let O=Math.asin(b.clamp(new d(1,0,0).applyQuaternion(t.q).y,-1,1));t.pitch>0&&t.p.y-f.ground<.15*z*1.6&&(we=Math.min(we,t.pitch*b.clamp((Ct-b.degToRad(1)-O)/b.degToRad(1.5),-.5,1)))}let eo=-we*b.degToRad(16)*Pe,Lo=t.roll*b.degToRad(20)*Pe,Ie=-t.yaw*b.degToRad(22)*Math.max(Pe,.45),oo=1-v.t;f.autoFlap&&(t.flap+=(f.autoFlap(G,oo)-t.flap)*Math.min(1,o*.8));let Jt=t.flap*.8,Re=M.z+M.a*nt+M.flap*Jt-M.de*eo*.1;Math.abs(nt)>M.stall&&(Re=Math.sign(nt)*(M.a*M.stall)*Math.max(.35,1-(Math.abs(nt)-M.stall)*3)+M.flap*Jt*.5);let Go=T.z+T.k*Re*Re+T.flap*Jt+T.gear*oo+.4*Math.max(0,Math.abs(nt)-M.stall),le=new d;if(G>.5){let $=A.clone().normalize(),O=new d(0,0,1).cross($).normalize();le.addScaledVector(O,Pt*u.S*Re),le.addScaledVector($,-Pt*u.S*Go),le.z+=-Pt*u.S*.6*Q}le.x+=Ae;let no=t.w.x*u.b/(2*G),Ue=t.w.y*u.b/(2*G),Le=t.w.z*u.c/(2*G),Bo=u.m*ve/Math.max(1,Pt*u.S)-M.flap*Jt;t.trim+=(-x.a*b.clamp(Bo/M.a,0,M.stall*.7)-x.flap*Jt-t.trim)*Math.min(1,o*.8);let qo=t.trim*(1-b.clamp(t.wow??1,0,1)),Dt=new d(Pt*u.S*u.b*(V.b*Q+V.p*no+V.da*Lo+V.r*Ue),Pt*u.S*u.b*(P.b*-Q+P.r*Ue+P.dr*Ie),Pt*u.S*u.c*(x.z+x.a*nt+x.q*Le+x.de*eo+x.flap*Jt+qo));if(t.assist&&G>8*Y){let $=new d(0,0,1).applyQuaternion(t.q),O=Math.asin(b.clamp(-$.y,-1,1)),yt=Math.asin(b.clamp(t.v.y/G,-1,1)),wt=Pt*u.S,Et=Math.abs(t.roll)>=.05;Et&&(t.bankHold=O);let te=Math.abs(t.bankHold??0)<b.degToRad(12)?0:b.clamp(t.bankHold,-.79,.79);Et?Dt.x+=wt*u.b*-.2*no:Dt.x+=u.I.x*6*(.8*(te-O)-t.w.x);let $t=u.m*ve/Math.max(1,wt)*(1/Math.max(.45,Math.cos(O))-1)/M.a,ee=Math.abs(t.pitch)>=.05;(ee||t.onGround)&&(t.pathHold=b.clamp(yt,0,.26)),ee?Dt.z+=wt*u.c*-3*Le:Dt.z+=wt*u.c*(-.6*(yt-(t.pathHold??0))-3*Le-x.a*$t)+u.I.z*4*(.8*((t.pathHold??0)-yt)-t.w.z),Dt.z+=wt*u.c*-2.5*Math.max(0,nt-.8*M.stall);let De=-(ve*Math.tan(b.clamp(O,-1.2,1.2)))/G*Math.cos(O)*u.b/(2*G);Dt.y+=wt*u.b*(-.03*Q-.5*(Ue-De))}let Ge=le.clone().applyMatrix4(_);Ge.y-=u.m*ve;let ao=new d,ue=!1,ro=0,he=v.t<.05?m:F;for(let $ of he){let O=$.p.clone().applyQuaternion(t.q),yt=O.clone().add(t.p),wt=rt().heightAt(yt.x,yt.z)-yt.y;if(wt<=0)continue;wt>.3*z&&B("contra el terreno"),ue=!0;let Et=t.v.clone().add(new d().copy(t.w).applyQuaternion(t.q).cross(O)),te=Math.max(0,1250*ct*7.2*wt/z-36*ct*7.2*Et.y);ro+=te;let de=new d(0,te,0),$t=new d(1,0,0).applyQuaternion(t.q).setY(0).normalize(),ee=new d(0,1,0).cross($t),De=he===F?.5:.02+.5*t.brake,so=u.m/he.length,$e=Et.dot($t);de.addScaledVector($t,-Math.sign($e)*Math.min(Math.abs($e)*40*ct,De*te,.5*so*Math.abs($e)/o));let io=$.steer?Et.dot(ee)+$t.dot(Et)*Ie*.8:Et.dot(ee),co=Math.min(.9*te,.5*so*Math.abs(io)/o+($.steer?Math.abs($t.dot(Et)*Ie)*400*ct:0));de.addScaledVector(ee,-b.clamp(io*400*ct,-co,co)),Ge.add(de),ao.add(O.clone().cross(de)),he===F&&-Et.y>2.5&&B("aterrizaje de panza demasiado fuerte"),he===m&&-Et.y>4&&B("aterrizaje demasiado fuerte, se rompi\xF3 el tren")}t.v.addScaledVector(Ge,o/u.m),t.p.addScaledVector(t.v,o);let Be=Dt.add(ao.applyMatrix4(ot)),Do=new d(u.I.x*t.w.x,u.I.y*t.w.y,u.I.z*t.w.z),qe=t.w.clone().cross(Do);t.w.x+=(Be.x-qe.x)/u.I.x*o,t.w.y+=(Be.y-qe.y)/u.I.y*o,t.w.z+=(Be.z-qe.z)/u.I.z*o,ue&&t.w.multiplyScalar(Math.pow(.995,o*480));let Te=t.q.clone().multiply(new fe(t.w.x*o*.5,t.w.y*o*.5,t.w.z*o*.5,0));t.q.x+=Te.x,t.q.y+=Te.y,t.q.z+=Te.z,t.q.w+=Te.w,t.q.normalize();for(let $ of C){let O=L.copy($).applyQuaternion(t.q).add(t.p),yt=rt().hit(O);if(yt){B(`choque contra ${yt}`);break}if(rt().heightAt(O.x,O.z)-O.y>.03*z){B($.tail?"la cola contra el suelo":$.z?"una punta de ala toc\xF3 el suelo":$.x>0?"el morro contra el suelo":"la cola contra el suelo");break}}return t.crashed?{V:G,alpha:nt,onGround:ue,thrust:Ae}:(p({roll:t.roll,pitch:t.pitch,yaw:t.yaw,flap:t.flap}),t.onGround=ue,t.wow=(t.wow??1)+(ro/(u.m*ve)-(t.wow??1))*Math.min(1,o*8),{V:G,alpha:nt,onGround:ue,thrust:Ae})}let k={V:0,alpha:0,onGround:!0,thrust:0},pt=!1;function At(o,R){pt=!0,s=R;for(let H=0;H<8&&!t.crashed;H++)k=tt(o/8);return k}let Xt=new d(-3.4*z,.9*z,0),qt=0;function Ht(o){if(t.crashed){ke(`<b>Accidente</b> \xB7 ${t.crashWhy}<br>${w()?"Reinicio":"R"} para volver a la pista`);return}if(!pt){s=(g==null?void 0:g.read())??null,qt=Math.min(qt+o,.25);let ot=Math.floor(qt*480);qt-=ot/480;for(let G=0;G<ot&&!t.crashed;G++)k=tt(1/480)}ie(o,k),rt().setWind(J,o),e.position.copy(t.p),f.cg&&e.position.sub(L.copy(f.cg).applyQuaternion(t.q)),e.quaternion.copy(t.q);let R=new d(1,0,0).applyQuaternion(t.q),H=new d(0,1,0).applyQuaternion(t.q);if(t.cam==="chase"){let ot=(i.aspect<1?2.6:3.4)*z,G=R.clone().multiplyScalar(-ot).add(new d(0,ot*.27,0));Xt.lerp(G,Math.min(1,o*3)),i.position.copy(t.p).add(Xt),i.up.set(0,1,0),i.lookAt(t.p.clone().addScaledVector(R,2*z).add(new d(0,(w()?-.8:-.5)*z,0)))}else i.position.copy(t.p).addScaledVector(R,f.eye[0]).addScaledVector(H,f.eye[1]),i.up.copy(H),i.lookAt(i.position.clone().addScaledVector(R,10*z).addScaledVector(H,-1.7*z));let S=t.cam==="chase"?null:70;S&&i.fov!==S&&(i.fov=S,i.updateProjectionMatrix()),!S&&t.cam!==Ht.cam&&Ve(),t.cam!==Ht.cam&&Ne(t.cam!=="cockpit"),Ht.cam=t.cam;let D=f.hud?null:l(a.f),gt=Math.max(0,t.p.y-rt().heightAt(t.p.x,t.p.z)),et=k.V*3.6,j=t.v.y,_=k.alpha>M.stall;if(innerWidth<560){ke(`<b>${et.toFixed(0)}</b> km/h \xB7 <b>${gt.toFixed(0)}</b> m \xB7 ${j>=0?"+":""}${j.toFixed(1)} m/s<br>`+(f.hud?f.hud(k,t,!0):a.on?`<b>${Math.round(D.n*a.spin/1e3)}k</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 gas ${(t.throttle*100).toFixed(0)} %`:"MW54 apagada \xB7 Motor para arrancar")+(_?"<br><b>P\xC9RDIDA</b> \xB7 baja el morro":t.brake?"<br>frenos":""));return}ke(`<b>${et.toFixed(0)}</b> km/h \xB7 <b>${gt.toFixed(1)}</b> m \xB7 ${j>=0?"+":""}${j.toFixed(1)} m/s \xB7 \u03B1 ${b.radToDeg(k.alpha).toFixed(0)}\xB0<br>`+(f.hud?f.hud(k,t,!1):`MW54 ${a.on?`<b>${Math.round(D.n*a.spin).toLocaleString("es-ES")}</b> rpm \xB7 ${k.thrust.toFixed(0)} N \xB7 EGT ${Math.round(15+(D.egt-15)*a.heat)} \xB0C`:`apagada (${w()?"Motor":"E"} para arrancar)`} \xB7 gas ${(t.throttle*100).toFixed(0)} %`)+`<br>Viento ${J.length().toFixed(1)} m/s \xB7 Tren ${v.t<.05?"abajo":v.t>.95?"arriba":"en tr\xE1nsito"} \xB7 flaps ${f.autoFlap?"auto ":""}${(t.flap*(f.flapDeg??40)).toFixed(0)}\xB0 \xB7 gir\xF3scopo ${t.assist?"s\xED":"no"}${t.brake?" \xB7 frenos":""}${_?" \xB7 <b>P\xC9RDIDA</b>":""}`)}function Ne(o){for(let R of f.canopy??[])R.visible=o}let Je="";function ke(o){o!==Je&&(Je=o,document.getElementById("hud").innerHTML=o)}function Ve(){i.fov=b.clamp(b.radToDeg(2*Math.atan(Math.tan(b.degToRad(28))/i.aspect)),40,66),i.updateProjectionMatrix()}function Fe(o,R=o){o&&rt(),o&&!X.visible&&(dt??=Mt(),Vt??=new _e(r).fromScene(kt,0,1,2e4,{size:q}).texture,Gt=n.background,n.background=dt,bt=n.environment,ft=n.environmentIntensity,n.environment=Vt,n.environmentIntensity=.55),!o&&X.visible&&(n.background=Gt,n.environment=bt,n.environmentIntensity=ft),X.visible=o,at.visible=R;let H=Math.sqrt(y);n.fog=o?new je(11124692,900*H,(c?4500:6500)*H):null,i.up.set(0,1,0),i.near=o?.004*z:.01,i.far=o?12e3*y:50,o?Ve():(i.fov=32,i.updateProjectionMatrix())}let to=!1;function Uo(o=null){if(to||X.visible)return;to=!0,rt(),dt??=Mt(),Vt??=new _e(r).fromScene(kt,0,1,2e4,{size:q}).texture;let R={bg:n.background,env:n.environment,fog:n.fog,fx:at.visible};n.background=dt,n.environment=Vt,n.fog=new je(11124692,900,6500),X.visible=!0,at.visible=!0;let H=r.getRenderTarget();try{r.setRenderTarget(o),r.compileAsync(n,i).catch(()=>{})}finally{r.setRenderTarget(H),X.visible=!1,at.visible=R.fx,n.background=R.bg,n.environment=R.env,n.fog=R.fog}}return{prewarm:Uo,enter(){Fe(!0),Qt(),g==null||g.reset(0),addEventListener("keydown",ye),addEventListener("keyup",Yt),Xt.set(-3.4*z,.9*z,0)},exit(){Fe(!1),removeEventListener("keydown",ye),removeEventListener("keyup",Yt),lt.clear(),Ne(!0),Ht.cam=null,document.fullscreenElement&&document.exitFullscreen().catch(()=>{}),e.position.copy(ce.pos),e.quaternion.copy(ce.quat)},update:Ht,simulate:At,endTest(){pt=!1},fit:Ve,showWorld:Fe,home:ce,get terrain(){return rt()},airframe:f,state:t}}var Ze=4;function Ye(n){let r=(c,E)=>{let p=new Float32Array(c*c),v=E;for(let g=0;g<p.length;g++)v=v*1664525+1013904223>>>0,p[g]=v/4294967296;return(g,f)=>{let q=g*c,u=f*c,M=Math.floor(q),T=Math.floor(u),x=q-M,V=u-T;x=x*x*(3-2*x),V=V*V*(3-2*V);let P=(m,C)=>p[(C%c+c)%c*c+(m%c+c)%c];return(P(M,T)*(1-x)+P(M+1,T)*x)*(1-V)+(P(M,T+1)*(1-x)+P(M+1,T+1)*x)*V}},i=[[5,.25],[12,.25],[30,.2],[80,.15],[200,.15]].map(([c,E],p)=>[r(c,7+p*31),E]),e=[r(3,101),r(11,202)],l=new Uint8ClampedArray(n*n*4),a=new Uint8ClampedArray(n*n*4);for(let c=0;c<n;c++)for(let E=0;E<n;E++){let p=E/n,v=c/n,g=0;for(let[V,P]of i)g+=V(p,v)*P;let f=Math.random(),q=f>.985?.12*Math.random():f<.01?-.16*Math.random():(Math.random()-.5)*.04,u=36+(g-.5)*12+q*110,M=(c*n+E)*4;l[M]=u,l[M+1]=u+2,l[M+2]=u+5,l[M+3]=255;let x=160+(.5*e[0](p,v)+.5*e[1](p,v)-.5)*60+Math.abs(q)*300;a[M]=a[M+1]=a[M+2]=x,a[M+3]=255}return{c:l,r:a}}function en(n,r){let i=[["#24262a"],["#a0a0a0"]].map(([a])=>{let c=document.createElement("canvas");c.width=c.height=r;let E=c.getContext("2d");return E.fillStyle=a,E.fillRect(0,0,r,r),c}),e=i.map(a=>{let c=new Ut(a);return c.wrapS=c.wrapT=be,c.anisotropy=n.capabilities.getMaxAnisotropy(),c});e[0].colorSpace=Wt;let l=({c:a,r:c})=>{[a,c].forEach((E,p)=>{i[p].getContext("2d").putImageData(new ImageData(E,r,r),0,0),e[p].needsUpdate=!0})};try{let a=`onmessage = (e) => { const o = (${Ye})(e.data); postMessage(o, [o.c.buffer, o.r.buffer]); close(); };`,c=URL.createObjectURL(new Blob([a],{type:"text/javascript"})),E=new Worker(c);E.onmessage=p=>{l(p.data),URL.revokeObjectURL(c)},E.onerror=p=>{p.preventDefault(),URL.revokeObjectURL(c),l(Ye(r))},E.postMessage(r)}catch{l(Ye(r))}return e}function on(n,r,i){n.onBeforeCompile=e=>{e.uniforms.uFade={value:new Mo(r,i)},e.uniforms.uBg={value:new ut(855826)},e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFloor;
uniform vec2 uFade;
uniform vec3 uBg;`).replace("#include <tonemapping_fragment>",`gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(uFade.x, uFade.y, length(vFloor)));
#include <tonemapping_fragment>`)}}function nn(n,{W:r,D:i,box:e,dash:l,stops:a,stop:c}){let E=Math.min(512,2600/r),p=document.createElement("canvas");p.width=r*E,p.height=i*E;let v=p.getContext("2d"),g=m=>(m+r/2)*E,f=m=>(m+i/2)*E,q="#d9a93a";v.fillStyle=q;for(let[m,C]of[[e.x0,1],[e.x1,-1]])for(let[F,y]of[[e.z0,1],[e.z1,-1]])v.fillRect(Math.min(g(m),g(m+C*e.arm)),Math.min(f(F),f(F+y*e.w)),e.arm*E,e.w*E),v.fillRect(Math.min(g(m),g(m+C*e.w)),Math.min(f(F),f(F+y*e.arm)),e.w*E,e.arm*E);let[u,M,T]=l;for(let m=e.x0+M/2;m<e.x1-1.5*M;m+=M)v.fillRect(g(m),f(-T/2),u*E,T*E);let x=M*.7;v.beginPath(),v.moveTo(g(e.x1-x*.3),f(0)),v.lineTo(g(e.x1-x),f(-x*.28)),v.lineTo(g(e.x1-x),f(x*.28)),v.closePath(),v.fill(),v.fillStyle="#e6e2d6";for(let[m,C]of a)v.fillRect(g(m-c[0]*2.3),f(C-c[1]/2),c[0]*E,c[1]*E);v.globalCompositeOperation="destination-out";for(let m=0;m<14e3;m++)v.fillStyle=`rgba(0,0,0,${Math.random()*.6})`,v.fillRect(Math.random()*p.width,Math.random()*p.height,1+Math.random(),1+Math.random());let V=new Ut(p);V.colorSpace=Wt,V.anisotropy=n.capabilities.getMaxAnisotropy();let P=new Z(new St(r,i),new mt({map:V,transparent:!0,roughness:.5,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));return P.rotation.x=-Math.PI/2,P.receiveShadow=!0,P}function an({w:n,d:r,x:i}){let e=document.createElement("canvas");e.width=e.height=256;let l=e.getContext("2d"),a=l.createRadialGradient(128,128,0,128,128,128);a.addColorStop(0,"rgba(0,0,0,0.55)"),a.addColorStop(.5,"rgba(0,0,0,0.22)"),a.addColorStop(1,"rgba(0,0,0,0)"),l.fillStyle=a,l.fillRect(0,0,256,256);let c=new Z(new St(n,r),new go({map:new Ut(e),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));return c.rotation.x=-Math.PI/2,c.position.x=i,c}function pn(n,{y:r,fade:i,stand:e,ao:l,res:a=2048}){let[c,E]=en(n,a),p=Math.ceil(i[1]*2.2/Ze);for(let q of[c,E])q.repeat.set(p,p);let v=new mt({map:c,roughnessMap:E,roughness:.7,metalness:0,envMapIntensity:.35});on(v,i[0],i[1]);let g=new It,f=new Z(new St(Ze*p,Ze*p),v);return f.rotation.x=-Math.PI/2,f.receiveShadow=!0,g.add(f,nn(n,e),an(l)),g.position.y=r,g}var ge=64;function Xe(n,r){for(let l=0;l<n.length-1;l++){let[a,c,E]=n[l],[p,v,g]=n[l+1];if(r<=p){let f=(r-a)/Math.max(1e-6,p-a),q=E+(g-E)*f;return c.map((u,M)=>(u+(v[M]-u)*f)*q)}}let[,i,e]=n[n.length-1];return i.map(l=>l*e)}function mn(n,r,{steps:i=40}={}){var g,f,q;let e=new Float32Array(ge*2*4),l=new bo(e,ge,2,mo,po);l.magFilter=l.minFilter=fo,l.wrapS=l.wrapT=ho;let a={uTime:{value:0},uIntensity:{value:0},uReach:{value:1},uDiamond:{value:0},uSpacing:{value:((g=r.diamonds)==null?void 0:g.spacing)??.1},uCount:{value:((f=r.diamonds)==null?void 0:f.count)??6},uDiaColor:{value:new ut(...((q=r.diamonds)==null?void 0:q.color)??[1,.85,.6])},uGrad:{value:l},uTurb:{value:r.turbulence??1}},c=new Se({uniforms:a,transparent:!0,depthWrite:!1,blending:uo,side:xe,defines:{STEPS:i},vertexShader:`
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
      }`}),E=[],p={};function v(u){let M=Object.keys(r.modes);for(let T=0;T<2;T++)for(let x=0;x<ge;x++){let V=x/(ge-1),P=[0,0,0];for(let m of M){if(!u[m])continue;let C=Xe(r.modes[m][T?"edge":"core"],V);for(let F=0;F<3;F++)P[F]+=C[F]*u[m]}e.set([P[0],P[1],P[2],1],(T*ge+x)*4)}l.needsUpdate=!0}return{add(u,M,{length:T,r:x,h:V=1,w:P=1,light:m=!0}){let C=new oe(1,2,2);C.translate(-.5,0,0);let F=new Z(C,c);F.position.copy(M),F.scale.set(T,x*V,x*P),F.frustumCulled=!1,F.userData.noAO=!0,F.visible=!1,u.add(F);let y=null;return m&&r.light&&(y=new Vo(16755302,0,r.light.distance,2),y.position.copy(M).add(new d(-T*.12,0,0)),u.add(y)),E.push({mesh:F,lamp:y}),F},update({w:u,level:M,optimal:T,reach:x=1,time:V,visible:P}){Object.keys(u).some(y=>Math.abs((p[y]??0)-u[y])>.01)&&(p={...u},v(p)),a.uTime.value=V,a.uIntensity.value=M*(r.brightness??1),a.uDiamond.value=T,a.uReach.value=x;let m=Xe(Object.values(r.modes)[0].core,.1),C=[0,0,0];for(let[y,z]of Object.entries(p)){if(!z)continue;let W=Xe(r.modes[y].core,.15);C=C.map((Y,ct)=>Y+W[ct]*z)}let F=Math.max(...C,.001);for(let y of E)y.mesh.visible=P&&M>.01,y.lamp&&(y.lamp.visible=y.mesh.visible,y.lamp.color.setRGB(C[0]/F,C[1]/F,C[2]/F),y.lamp.intensity=r.light.intensity*M*Math.min(1,F/2)*(.92+.08*Math.sin(V*37+m[0])))}}}export{hn as a,dn as b,pn as c,mn as d};
