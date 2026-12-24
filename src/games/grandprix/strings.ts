/**
 * Every word on screen, in the site's three languages. Kept beside the game
 * and not in `src/i18n/translations.ts` because the page is unlisted and never
 * reaches the public build, and because the game also runs outside the site.
 */
const en = {
  loading: 'Warming the tyres', building: 'Laying the track', failed: 'This browser could not start the 3D graphics. The game needs WebGL 2.',
  tagline: 'Sixteen circuits. One seat worth having.', newSeason: 'New season', carryOn: 'Continue season', single: 'Single race', trial: 'Time attack', options: 'Options', how: 'How to drive', back: 'Back',
  replaceSave: 'Start again? Your season at round {n} will be lost.', yesNew: 'Start a new season', keep: 'Keep it',
  round: 'Round {n} of {of}', length: 'Length', corners: 'Corners', laps: 'Laps', weather: 'Weather', wet: 'Wet', dry: 'Dry', yourBest: 'Your best',
  qualify: 'Qualify', skip: 'Start from the back', toGrid: 'To the grid', race: 'Race', drive: 'Drive', standings: 'Championship', team: 'Team', points: 'Points', titles: 'Titles',
  rivalPick: 'Name a rival', rivalWhy: 'Finish ahead of them twice more than they beat you and their car is yours. Lose and you move down.', rivalNow: 'Your rival: {name}, {team}', duelUp: 'You lead by {n}', duelDown: 'You trail by {n}', duelLevel: 'All square', noRival: 'No rival this round',
  grid: 'The grid', gridPos: 'You start {n}', result: 'Result', next: 'Next', retry: 'Race again', again: 'Again', toMenu: 'Main menu', quit: 'Leave the race', resume: 'Resume', restart: 'Restart', paused: 'Paused',
  won: 'Victory', podium: 'On the podium', scored: 'In the points', finished: 'P{n}', gained: '+{n}',
  duelWon: 'You beat {name}', duelLost: '{name} beat you', seatUp: 'The seat is yours: you drive for {team} now', seatDown: 'You lose your seat and move to {team}',
  champion: 'World champion', seasonDone: 'Season over: you finish P{n}', nextYear: 'On to next season',
  lap: 'Lap {n} of {of}', best: 'Best', target: 'Target', you: 'You', lastLap: 'Final lap', newBest: 'New best lap', fastest: 'Your fastest lap', go: 'Go!', perfect: 'Perfect apex', good: 'Good apex', draft: 'Slipstream', gainedPos: 'P{n}', beatRival: 'Past {name}!', lostRival: '{name} is through', resetCar: 'Back on track', record: 'New record', provisional: 'Provisional P{n}',
  medalGold: 'Gold', medalSilver: 'Silver', medalBronze: 'Bronze', pickCircuit: 'Pick a circuit', pickCar: 'Pick a car',
  difficulty: 'Rivals', rookie: 'Rookie', pro: 'Pro', ace: 'Ace', quality: 'Graphics', low: 'Low', medium: 'Medium', high: 'High', raceLaps: 'Race length', lapsN: '{n} laps', line: 'Braking line', autoBrake: 'Braking help', gears: 'Gears', manual: 'Manual', auto: 'Automatic', view: 'Camera', chase: 'Chase', lowView: 'Low chase', pod: 'Airbox', cockpit: 'Cockpit', on: 'On', off: 'Off', difficultyNote: 'Changes apply from the next race.',
  kSteer: 'Steer', kGas: 'Accelerate', kBrake: 'Brake', kBoost: 'Boost', kGears: 'Gears, when manual', kView: 'Change camera', kBehind: 'Look behind', kReset: 'Back on track', kPause: 'Pause', space: 'Space', orWord: 'or', padNote: 'Gamepad: left stick, triggers, B for boost.', boostNote: 'Boost fills in a slipstream and with every apex you hit. Spend it on the straights.',
  damage: 'Damage and pit stops', autoGas: 'Automatic throttle (touch)', kPit: 'Call the pits', damageNote: 'With damage on, parts break and tyres wear. Call the pits and the car drives itself in at the end of the lap.', touchNote: 'Touch: slide a thumb on the left pad to steer. Gas, brake and boost are on the right.', btnGas: 'Gas', btnPit: 'Pit', boostReady: 'Boost ready: press {key}', boxing: 'Boxing this lap', missedPit: 'Too late: next time round', inPits: 'In the pits', pitGo: 'Go, go, go!', broke: '{what} gone!', frontWing: 'Front wing', rearWing: 'Rear wing', wheel: 'Wheel', engine: 'Engine', tyres: 'Tyres', tyresWorn: 'Tyres worn: {key} to pit', carHurt: 'Car damaged: {key} to pit',
  btnBrake: 'Brake', btnBoost: 'Boost', btnLeft: 'Left', btnRight: 'Right', fullscreen: 'Full screen'
};
export type Strings = Record<keyof typeof en, string>;

const es: Strings = {
  loading: 'Calentando neumáticos', building: 'Asfaltando la pista', failed: 'Este navegador no ha podido iniciar los gráficos 3D. El juego necesita WebGL 2.',
  tagline: 'Dieciséis circuitos. Un solo asiento que merece la pena.', newSeason: 'Nueva temporada', carryOn: 'Seguir la temporada', single: 'Carrera suelta', trial: 'Contrarreloj', options: 'Opciones', how: 'Cómo se conduce', back: 'Volver',
  replaceSave: '¿Empezar de nuevo? Perderás tu temporada en la ronda {n}.', yesNew: 'Empezar otra temporada', keep: 'Conservarla',
  round: 'Ronda {n} de {of}', length: 'Longitud', corners: 'Curvas', laps: 'Vueltas', weather: 'Tiempo', wet: 'Mojado', dry: 'Seco', yourBest: 'Tu mejor',
  qualify: 'Clasificación', skip: 'Salir el último', toGrid: 'A la parrilla', race: 'Carrera', drive: 'Conducir', standings: 'Campeonato', team: 'Equipo', points: 'Puntos', titles: 'Títulos',
  rivalPick: 'Elige un rival', rivalWhy: 'Acaba delante dos veces más que él y su coche es tuyo. Si pierdes, bajas de equipo.', rivalNow: 'Tu rival: {name}, {team}', duelUp: 'Ganas por {n}', duelDown: 'Pierdes por {n}', duelLevel: 'Empatados', noRival: 'Sin rival esta ronda',
  grid: 'La parrilla', gridPos: 'Sales {n}.º', result: 'Resultado', next: 'Siguiente', retry: 'Repetir carrera', again: 'Otra vez', toMenu: 'Menú principal', quit: 'Dejar la carrera', resume: 'Seguir', restart: 'Reiniciar', paused: 'Pausa',
  won: 'Victoria', podium: 'En el podio', scored: 'En los puntos', finished: 'P{n}', gained: '+{n}',
  duelWon: 'Has ganado a {name}', duelLost: '{name} te ha ganado', seatUp: 'El asiento es tuyo: ahora corres con {team}', seatDown: 'Pierdes el asiento y pasas a {team}',
  champion: 'Campeón del mundo', seasonDone: 'Fin de temporada: acabas P{n}', nextYear: 'A por la próxima temporada',
  lap: 'Vuelta {n} de {of}', best: 'Mejor', target: 'Objetivo', you: 'Tú', lastLap: 'Última vuelta', newBest: 'Mejor vuelta', fastest: 'Tu vuelta más rápida', go: '¡Ya!', perfect: 'Vértice perfecto', good: 'Buen vértice', draft: 'Rebufo', gainedPos: 'P{n}', beatRival: '¡Adelantas a {name}!', lostRival: '{name} te pasa', resetCar: 'De vuelta a la pista', record: 'Nuevo récord', provisional: 'P{n} provisional',
  medalGold: 'Oro', medalSilver: 'Plata', medalBronze: 'Bronce', pickCircuit: 'Elige circuito', pickCar: 'Elige coche',
  difficulty: 'Rivales', rookie: 'Novatos', pro: 'Profesionales', ace: 'Ases', quality: 'Gráficos', low: 'Bajos', medium: 'Medios', high: 'Altos', raceLaps: 'Duración', lapsN: '{n} vueltas', line: 'Línea de frenada', autoBrake: 'Ayuda de frenada', gears: 'Marchas', manual: 'Manuales', auto: 'Automáticas', view: 'Cámara', chase: 'Detrás', lowView: 'Detrás, baja', pod: 'Toma de aire', cockpit: 'Cabina', on: 'Sí', off: 'No', difficultyNote: 'Los cambios valen desde la próxima carrera.',
  kSteer: 'Girar', kGas: 'Acelerar', kBrake: 'Frenar', kBoost: 'Turbo', kGears: 'Marchas, en manual', kView: 'Cambiar cámara', kBehind: 'Mirar atrás', kReset: 'Volver a la pista', kPause: 'Pausa', space: 'Espacio', orWord: 'o', padNote: 'Mando: palanca izquierda, gatillos, B para el turbo.', boostNote: 'El turbo se llena con el rebufo y con cada vértice que clavas. Gástalo en las rectas.',
  damage: 'Daños y paradas en boxes', autoGas: 'Acelerador automático (táctil)', kPit: 'Llamar a boxes', damageNote: 'Con daños, las piezas se rompen y los neumáticos se gastan. Llama a boxes y el coche entra solo al acabar la vuelta.', touchNote: 'Táctil: desliza el pulgar por la zona izquierda para girar. Gas, freno y turbo están a la derecha.', btnGas: 'Gas', btnPit: 'Boxes', boostReady: 'Turbo listo: pulsa {key}', boxing: 'Entras en esta vuelta', missedPit: 'Tarde: a la próxima vuelta', inPits: 'En boxes', pitGo: '¡Fuera, fuera!', broke: '¡Adiós, {what}!', frontWing: 'Alerón delantero', rearWing: 'Alerón trasero', wheel: 'Rueda', engine: 'Motor', tyres: 'Neumáticos', tyresWorn: 'Neumáticos gastados: {key} para boxes', carHurt: 'Coche dañado: {key} para boxes',
  btnBrake: 'Freno', btnBoost: 'Turbo', btnLeft: 'Izquierda', btnRight: 'Derecha', fullscreen: 'Pantalla completa'
};

const cat: Strings = {
  loading: 'Escalfant els pneumàtics', building: 'Asfaltant la pista', failed: 'Aquest navegador no ha pogut iniciar els gràfics 3D. El joc necessita WebGL 2.',
  tagline: 'Setze circuits. Un sol seient que val la pena.', newSeason: 'Temporada nova', carryOn: 'Continua la temporada', single: 'Cursa solta', trial: 'Contrarellotge', options: 'Opcions', how: 'Com es condueix', back: 'Torna',
  replaceSave: 'Vols tornar a començar? Perdràs la temporada a la ronda {n}.', yesNew: 'Comença una altra temporada', keep: 'Conserva-la',
  round: 'Ronda {n} de {of}', length: 'Longitud', corners: 'Revolts', laps: 'Voltes', weather: 'Temps', wet: 'Mullat', dry: 'Sec', yourBest: 'La teva millor',
  qualify: 'Classificació', skip: 'Surt l’últim', toGrid: 'A la graella', race: 'Cursa', drive: 'Condueix', standings: 'Campionat', team: 'Equip', points: 'Punts', titles: 'Títols',
  rivalPick: 'Tria un rival', rivalWhy: 'Acaba al davant dues vegades més que ell i el seu cotxe és teu. Si perds, baixes d’equip.', rivalNow: 'El teu rival: {name}, {team}', duelUp: 'Guanyes per {n}', duelDown: 'Perds per {n}', duelLevel: 'Empatats', noRival: 'Sense rival aquesta ronda',
  grid: 'La graella', gridPos: 'Surts {n}è', result: 'Resultat', next: 'Següent', retry: 'Repeteix la cursa', again: 'Una altra', toMenu: 'Menú principal', quit: 'Deixa la cursa', resume: 'Continua', restart: 'Reinicia', paused: 'Pausa',
  won: 'Victòria', podium: 'Al podi', scored: 'Als punts', finished: 'P{n}', gained: '+{n}',
  duelWon: 'Has guanyat {name}', duelLost: '{name} t’ha guanyat', seatUp: 'El seient és teu: ara corres amb {team}', seatDown: 'Perds el seient i passes a {team}',
  champion: 'Campió del món', seasonDone: 'Final de temporada: acabes P{n}', nextYear: 'Cap a la pròxima temporada',
  lap: 'Volta {n} de {of}', best: 'Millor', target: 'Objectiu', you: 'Tu', lastLap: 'Última volta', newBest: 'Millor volta', fastest: 'La teva volta més ràpida', go: 'Som-hi!', perfect: 'Vèrtex perfecte', good: 'Bon vèrtex', draft: 'Rebuf', gainedPos: 'P{n}', beatRival: 'Avances {name}!', lostRival: '{name} et passa', resetCar: 'De nou a la pista', record: 'Rècord nou', provisional: 'P{n} provisional',
  medalGold: 'Or', medalSilver: 'Plata', medalBronze: 'Bronze', pickCircuit: 'Tria circuit', pickCar: 'Tria cotxe',
  difficulty: 'Rivals', rookie: 'Novells', pro: 'Professionals', ace: 'Asos', quality: 'Gràfics', low: 'Baixos', medium: 'Mitjans', high: 'Alts', raceLaps: 'Durada', lapsN: '{n} voltes', line: 'Línia de frenada', autoBrake: 'Ajuda de frenada', gears: 'Marxes', manual: 'Manuals', auto: 'Automàtiques', view: 'Càmera', chase: 'Darrere', lowView: 'Darrere, baixa', pod: 'Presa d’aire', cockpit: 'Cabina', on: 'Sí', off: 'No', difficultyNote: 'Els canvis valen des de la pròxima cursa.',
  kSteer: 'Gira', kGas: 'Accelera', kBrake: 'Frena', kBoost: 'Turbo', kGears: 'Marxes, en manual', kView: 'Canvia la càmera', kBehind: 'Mira enrere', kReset: 'Torna a la pista', kPause: 'Pausa', space: 'Espai', orWord: 'o', padNote: 'Comandament: palanca esquerra, gallets, B per al turbo.', boostNote: 'El turbo s’omple amb el rebuf i amb cada vèrtex que claves. Gasta’l a les rectes.',
  damage: 'Danys i parades a boxs', autoGas: 'Accelerador automàtic (tàctil)', kPit: 'Crida als boxs', damageNote: 'Amb danys, les peces es trenquen i els pneumàtics es gasten. Crida als boxs i el cotxe entra sol en acabar la volta.', touchNote: 'Tàctil: llisca el polze per la zona esquerra per girar. Gas, fre i turbo són a la dreta.', btnGas: 'Gas', btnPit: 'Boxs', boostReady: 'Turbo a punt: prem {key}', boxing: 'Entres en aquesta volta', missedPit: 'Tard: a la pròxima volta', inPits: 'Als boxs', pitGo: 'Fora, fora!', broke: 'Adeu, {what}!', frontWing: 'Aleró davanter', rearWing: 'Aleró posterior', wheel: 'Roda', engine: 'Motor', tyres: 'Pneumàtics', tyresWorn: 'Pneumàtics gastats: {key} per als boxs', carHurt: 'Cotxe tocat: {key} per als boxs',
  btnBrake: 'Fre', btnBoost: 'Turbo', btnLeft: 'Esquerra', btnRight: 'Dreta', fullscreen: 'Pantalla completa'
};

export const STRINGS: Record<'en' | 'es' | 'cat', Strings> = { en, es, cat };
