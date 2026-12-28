/// <reference types="vite/client" />
/** Program text for the local workers, assembled by vite.config.ts from vendor/. */
declare module 'virtual:engines'{
 export const engineSource:string
 export const workerSource:string
 export const ocrWorker:string
 export const ocrModels:Record<'eng'|'spa',string>
 export const notices:string
}
