import '@fontsource-variable/anybody/wdth.css'
import './style.css'
import { crowd } from './crowd.ts'
import { play } from './play.ts'

if (location.hash === '#crowd') crowd()
else play()
