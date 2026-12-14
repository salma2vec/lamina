import {test,expect} from '@playwright/test';
test('real browser loads the module Worker and replays a boundary study',async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto('/');
  const report=await page.evaluate(async()=>{
    const {boundaryStudyInWorker}=await import('/src/ui/export.js');
    return boundaryStudyInWorker({labels:[0,0,0,0,1,0,0,0,0],width:3,height:3,pixelWidthMM:1,pixelHeightMM:1});
  });
  expect(report.optimization.verification.valid).toBe(true);expect(report.clearance.status).toBe('complete');
  expect(report.optimization.result.status).toBe('blocked');expect(errors).toEqual([]);
});
test('full app grid completes in a Worker and exports an explicit scope',async({page})=>{
  await page.goto('/');
  const summary=await page.evaluate(async()=>{
    const {boundaryStudyInWorker}=await import('/src/ui/export.js');
    const report=await boundaryStudyInWorker({labels:Array(320*320).fill(1),width:320,height:320,pixelWidthMM:.1875,pixelHeightMM:.1875});
    return {clearance:report.clearance.status,valid:report.optimization.verification.valid,n:report.input.labels.length,scope:report.scope};
  });
  expect(summary.clearance).toBe('complete');expect(summary.valid).toBe(true);expect(summary.n).toBe(102400);
  expect(summary.scope).toContain('measured firing');
});
