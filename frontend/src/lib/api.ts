/** Central Laravel API client. Set VITE_API_BASE_URL to the backend base URL. */
const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'');
export class ApiError extends Error {status:number;payload:unknown;constructor(message:string,status:number,payload:unknown){super(message);this.name='ApiError';this.status=status;this.payload=payload}}

function apiOrigin(): string {
 return new URL(API_BASE, window.location.origin).origin;
}

function readXsrfToken(): string {
 const match=document.cookie.match(/(?:^|;\\s*)XSRF-TOKEN=([^;]+)/);
 if(!match) return '';
 try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}

let csrfRequest: Promise<void> | null = null;
async function ensureCsrfCookie(): Promise<string> {
 let token=readXsrfToken();
 if(token) return token;
 if(!csrfRequest) {
  csrfRequest=(async()=>{
   const response=await fetch(new URL('/sanctum/csrf-cookie',apiOrigin()).toString(),{
    method:'GET',credentials:'include',headers:{Accept:'application/json'}
   });
   if(!response.ok) throw new ApiError('Unable to initialize the secure session. Reload the page and sign in again.',response.status,await response.text());
  })().finally(()=>{csrfRequest=null;});
 }
 await csrfRequest;
 token=readXsrfToken();
 if(!token) throw new Error('Laravel did not issue an XSRF token. Check SESSION_DOMAIN, cookie settings and the /sanctum/csrf-cookie endpoint.');
 return token;
}

export async function apiRequest<T>(path:string,options:RequestInit={}):Promise<T>{
 if(!API_BASE) throw new Error('Laravel API is not configured. Set VITE_API_BASE_URL in .env.');
 const headers=new Headers(options.headers);headers.set('Accept','application/json');
 if(options.body && !(options.body instanceof FormData))headers.set('Content-Type','application/json');
 const method=(options.method||'GET').toUpperCase();
 if(['POST','PUT','PATCH','DELETE'].includes(method)) {
  const csrf=await ensureCsrfCookie();
  headers.set('X-XSRF-TOKEN',csrf);
 }
 const token=localStorage.getItem('pl_access_token');if(token)headers.set('Authorization',`Bearer ${token}`);
 const response=await fetch(`${API_BASE}${path.startsWith('/')?path:`/${path}`}`,{...options,method,headers,credentials:'include'});
 const contentType=response.headers.get('content-type')||'';const payload=contentType.includes('application/json')?await response.json():await response.text();
 if(!response.ok){if(response.status===401){localStorage.removeItem('pl_access_token');}const message=typeof payload==='object'&&payload&&'message'in payload?String((payload as {message:unknown}).message):`Request failed (${response.status})`;throw new ApiError(message,response.status,payload)}
 return payload as T;
}
export async function downloadFile(path:string,filename='download.zip'){
 const headers=new Headers({Accept:'application/octet-stream'});const token=localStorage.getItem('pl_access_token');if(token)headers.set('Authorization',`Bearer ${token}`);
 const response=await fetch(`${API_BASE}${path.startsWith('/')?path:`/${path}`}`,{headers,credentials:'include'});
 if(!response.ok){const type=response.headers.get('content-type')||'';const payload=type.includes('application/json')?await response.json():await response.text();const message=typeof payload==='object'&&payload&&'message'in payload?String((payload as {message:unknown}).message):`Download failed (${response.status})`;throw new ApiError(message,response.status,payload);}
 const blob=await response.blob();const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
}
export const api={upload:<T,>(path:string,data:FormData)=>apiRequest<T>(path,{method:'POST',body:data}),get:<T,>(path:string)=>apiRequest<T>(path),post:<T,>(path:string,data:unknown)=>apiRequest<T>(path,{method:'POST',body:JSON.stringify(data)}),put:<T,>(path:string,data:unknown)=>apiRequest<T>(path,{method:'PUT',body:JSON.stringify(data)}),delete:<T,>(path:string)=>apiRequest<T>(path,{method:'DELETE'})};
