import { describe,expect,it } from 'vitest';
import { validateGstin } from '../services/business/gstinValidation';
import { searchHsnDirectory,type HsnSacRecord } from '../services/business/hsnDirectoryService';
describe('Business expansion utilities',()=>{
 it('validates a known GSTIN structure and checksum',()=>{const result=validateGstin('27AAPFU0939F1ZV');expect(result.valid).toBe(true);expect(result.stateName).toBe('Maharashtra');expect(result.pan).toBe('AAPFU0939F');});
 it('rejects incorrect GSTIN lengths, state codes and checksums',()=>{expect(validateGstin('123').valid).toBe(false);expect(validateGstin('00AAPFU0939F1ZV').message).toContain('not recognized');expect(validateGstin('27AAPFU0939F1ZA').message).toContain('Checksum');});
 it('searches HSN/SAC data by code and description with type filters',()=>{const rows:HsnSacRecord[]=[{code:'8517',description:'Telephone sets and smartphones',type:'HSN'},{code:'9983',description:'Other professional services',type:'SAC'}];expect(searchHsnDirectory(rows,'phone')[0]?.code).toBe('8517');expect(searchHsnDirectory(rows,'9983','SAC')[0]?.type).toBe('SAC');expect(searchHsnDirectory(rows,'8517','SAC')).toHaveLength(0);expect(searchHsnDirectory(rows,'x')).toHaveLength(0);});
});
