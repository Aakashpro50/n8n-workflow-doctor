import {readFileSync} from "node:fs";
import {audit,publicResult,markdown,renameImpact} from "./core.mjs";
const args=process.argv.slice(2);
try{
 if(!args.length||args.length>4)throw Error("Usage: node cli.mjs workflow.json [--json | --rename=POSITION NEW_NAME]");
 const a=audit(readFileSync(args[0],"utf8"));
 if(args.length===1)process.stdout.write(markdown(a));
 else if(args.length===2&&args[1]==="--json")process.stdout.write(JSON.stringify(publicResult(a),null,2)+"\n");
 else if(args.length===3&&/^--rename=\d+$/.test(args[1]))process.stdout.write(markdown(a,renameImpact(a,Number(args[1].slice(9)),args[2])));
 else throw Error("Invalid options. Use --json or --rename=POSITION NEW_NAME.");
 if(a.summary.block)process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
