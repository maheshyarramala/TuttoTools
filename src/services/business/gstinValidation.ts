export interface GstinValidationResult { valid: boolean; normalized: string; stateCode: string; stateName?: string; pan?: string; message: string; }
const GST_STATE_CODES: Record<string,string> = {'01':'Jammu and Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh','05':'Uttarakhand','06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh','10':'Bihar','11':'Sikkim','12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur','15':'Mizoram','16':'Tripura','17':'Meghalaya','18':'Assam','19':'West Bengal','20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh','24':'Gujarat','26':'Dadra and Nagar Haveli and Daman and Diu','27':'Maharashtra','28':'Andhra Pradesh (old code)','29':'Karnataka','30':'Goa','31':'Lakshadweep','32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman and Nicobar Islands','36':'Telangana','37':'Andhra Pradesh','38':'Ladakh','97':'Other Territory'};
const BASE36='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function calculateGstinChecksum(firstFourteen:string):string {
 const value=firstFourteen.toUpperCase(); if(!/^[0-9A-Z]{14}$/.test(value)) return '';
 let sum=0, factor=2;
 for(let i=value.length-1;i>=0;i--){const code=BASE36.indexOf(value[i]??'');if(code<0)return '';const product=code*factor;sum+=Math.floor(product/36)+(product%36);factor=factor===2?1:2;}
 return BASE36[(36-(sum%36))%36]??'';
}
export function validateGstin(input:string):GstinValidationResult {
 const normalized=input.replace(/\s+/g,'').toUpperCase(), stateCode=normalized.slice(0,2), stateName=GST_STATE_CODES[stateCode];
 const base={valid:false,normalized,stateCode,stateName,pan:normalized.length>=12?normalized.slice(2,12):undefined};
 if(!normalized)return {...base,message:'Enter a 15-character GSTIN.'};
 if(normalized.length!==15)return {...base,message:`GSTIN must contain exactly 15 characters (currently ${normalized.length}).`};
 if(!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(normalized))return {...base,message:'GSTIN structure is invalid. Check the state code, PAN, entity number and Z character.'};
 if(!stateName)return {...base,message:`State code ${stateCode} is not recognized in this validator.`};
 const expected=calculateGstinChecksum(normalized.slice(0,14));
 if(normalized[14]!==expected)return {...base,message:`Checksum does not match. Expected final character: ${expected}.`};
 return {...base,valid:true,message:`GSTIN structure and checksum are valid for ${stateName}.`};
}
