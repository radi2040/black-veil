const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-BbjJ5ZtX.js","assets/index-CRY_I-9x.js","assets/index-BnuP0Iq8.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CRY_I-9x.js";
// node_modules/@capacitor/splash-screen/dist/esm/index.js
var SplashScreen = registerPlugin("SplashScreen", { web: () => __vitePreloadThunk(() => import("./web-BbjJ5ZtX.js").then((m) => () => new m.SplashScreenWeb()), __vite__mapDeps([0,1,2])) });
export { SplashScreen };
