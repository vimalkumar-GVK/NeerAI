import { parseOfficeAsync } from 'officeparser';

async function extract() {
    try {
        console.log("=== CheckPoint2.pptx ===");
        const txt2 = await parseOfficeAsync('d:\\AIWO\\CheckPoint2.pptx');
        console.log(txt2.substring(0, 3000));

        console.log("\n\n=== CheckPoint3.pptx ===");
        const txt3 = await parseOfficeAsync('d:\\AIWO\\CheckPoint3.pptx');
        console.log(txt3.substring(0, 3000));
    } catch (e) {
        console.error(e);
    }
}
extract();
