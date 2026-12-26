/** One source for the training data and its itemized explanations. */
export function demoPayrollAmounts(period:string, employeeNumber:string, monthlyBasePay:number){
 const month=Number(period.slice(5)), seq=Number(employeeNumber.replace(/\D/g,''))||1
 const seasonal=[0,120000,70000,0,180000,90000,0,150000,50000,220000,80000,300000][month-1]
 const individual=(seq%7)*12000
 const rate=month===2||month===9?0.1+(seq%3)*0.05:0
 return {seasonal,individual,rate,taxableAllowance:seasonal+individual,bonus:Math.round(monthlyBasePay*rate)}
}
