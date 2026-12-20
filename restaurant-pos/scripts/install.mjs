import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
// npm also runs this file as its install lifecycle hook.
if (['run','run-script'].includes(process.env.npm_command) && !process.env.UZBITE_INSTALL) {
 execFileSync(process.execPath,[process.env.npm_execpath,'install'],{stdio:'inherit',windowsHide:true,env:{...process.env,UZBITE_INSTALL:'1'}})
} else if (existsSync('node_modules/prisma/build/index.js')) {
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','generate'],{stdio:'inherit',windowsHide:true})
}
