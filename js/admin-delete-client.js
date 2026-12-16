import {adminAccountService} from './admin-account-service.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';

export async function deleteInactiveAccount(data){
    const service=await adminAccountService();
    try{
        const result=await httpsCallable(service,'deleteInactiveAccount',{timeout:45000})(data);
        if(result.data?.deleted===true)return;
    }catch(error){
        if(['functions/failed-precondition','functions/permission-denied','functions/invalid-argument'].includes(error.code))throw error;
    }
    throw Error('Deletion could not be confirmed. Refresh All statuses and reopen the account if it shows Deleting.');
}
