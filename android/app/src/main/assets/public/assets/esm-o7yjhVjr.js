const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-BEtsFx1I.js","assets/index-WXDiASSb.js","assets/index-CrwjsafU.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-WXDiASSb.js";
// node_modules/@capacitor/splash-screen/dist/esm/index.js
var SplashScreen = registerPlugin("SplashScreen", { web: () => __vitePreloadThunk(() => import("./web-BEtsFx1I.js").then((m) => () => new m.SplashScreenWeb()), __vite__mapDeps([0,1,2])) });
export { SplashScreen };
