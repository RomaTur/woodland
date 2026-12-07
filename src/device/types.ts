export type InspectorIdentity = {name:string};
export type PhotoAsset = {fileName:string;uri:string;width:number;height:number};
export type PdfAsset = {fileName:string;uri:string};
export interface WoodlandDevicePort {
 getIdentity():Promise<InspectorIdentity|null>;
 createIdentity(name:string,pin:string):Promise<InspectorIdentity>;
 unlock(pin:string):Promise<InspectorIdentity>;
 lock():Promise<void>;
 capturePhoto():Promise<PhotoAsset|null>;
 beginPhotoAttachment(fileName:string):Promise<void>;
 finishPhotoCapture(fileName:string,attached:boolean):Promise<void>;
 reconcilePhotos(retained:string[]):Promise<void>;
 updatePhotoReferences(added:string[],removed:string[]):Promise<void>;
 pickDate(initial:string):Promise<string|null>;
 createPdf(input:string):Promise<PdfAsset>;
 openReport(fileName:string):Promise<void>;
 shareReport(fileName:string):Promise<void>;
 printReport(fileName:string):Promise<void>;
}
