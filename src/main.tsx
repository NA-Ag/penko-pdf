import './settings'
import {createRoot} from 'react-dom/client'
import {startPrivacy,startSaving} from './actions'
import {App} from './App'
import {spanish} from './language'
import {keepOffline} from './offline'
import {Recovery} from './saving/Recovery'
import './style.css'

document.documentElement.lang=spanish()?'es':'en'
startPrivacy()
void startSaving(()=>createRoot(document.getElementById('root')!).render(<Recovery><App/></Recovery>))
keepOffline()
