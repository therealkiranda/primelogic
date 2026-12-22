/** Central Laravel API client. Set VITE_API_BASE_URL to the backend base URL. */
const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'');
export class ApiError extends Error {status:number;payload:unknown;constructor(message:string,status:number,payload:unknown){super(message);this.name='ApiError';this.status=status;this.payload=payload}}
export async function apiRequest<T>(path:string,options:RequestInit={}):Promise<T>{
 if(!API_BASE) throw new Error('Laravel API is not configured. Set VITE_API_BASE_URL in .env.');
 const headers=new Headers(options.headers);headers.set('Accept','application/json');
 if(options.body && !(options.body instanceof FormData))headers.set('Content-Type','application/json');
 const token=localStorage.getItem('pl_access_token');if(token)headers.set('Authorization',`Bearer ${token}`);
 const response=await fetch(`${API_BASE}${path.startsWith('/')?path:`/${path}`}`,{...options,headers,credentials:'include'});
 const contentType=response.headers.get('content-type')||'';const payload=contentType.includes('application/json')?await response.json():await response.text();
 if(!response.ok){if(response.status===401){localStorage.removeItem('pl_access_token');}const message=typeof payload==='object'&&payload&&'message'in payload?String((payload as {message:unknown}).message):`Request failed (${response.status})`;throw new ApiError(message,response.status,payload)}
 return payload as T;
}
export const api={get:<T,>(path:string)=>apiRequest<T>(path),post:<T,>(path:string,data:unknown)=>apiRequest<T>(path,{method:'POST',body:JSON.stringify(data)}),put:<T,>(path:string,data:unknown)=>apiRequest<T>(path,{method:'PUT',body:JSON.stringify(data)}),delete:<T,>(path:string)=>apiRequest<T>(path,{method:'DELETE'})};
