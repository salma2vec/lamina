import {runBoundaryStudy} from './study.js';
self.onmessage=event=>{
  try{self.postMessage({ok:true,report:runBoundaryStudy(event.data)});}
  catch(error){self.postMessage({ok:false,error:error.message});}
};
