# Pomodoro Desktop

## Installazione e dispositivi compatibili

L'applicazione è compatibile con **macOS**, **Windows** e **Linux** (tramite Electron).

### Requisiti
- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) (versione LTS consigliata, include `npm`)

### Download e avvio
```bash
git clone https://github.com/ptrmrb/pomodoro-desktop.git
cd pomodoro-desktop
npm install
npm start
```

### Aggiornamento
Per scaricare le ultime modifiche dal repository:
```bash
git pull
npm install
```

Per installare manualmente in un bundle macOS, includi `icon.png` nella cartella
`Contents/Resources/app/` e sostituisci `Contents/Resources/electron.icns` con
`icon.icns` prima di firmare nuovamente l'applicazione.

---

## Descrizione

**Pomodoro Desktop** è un timer Pomodoro minimalista realizzato con Electron. Presenta un'interfaccia pulita con finestra senza barra del titolo (*frameless*), trascinabile tenendo premuto in qualsiasi punto al di fuori dei pulsanti e dei controlli attivi.

---

## Funzionalità

- **Timer circolare e modalità**: supporto per *Focus*, *Pausa breve* e *Pausa lunga*, con indicatori visivi dei cicli completati e controllo rapido da tastiera (`Spazio` per avviare/mettere in pausa).
- **Preset di concentrazione**: selettore rapido con profili predefiniti (*Classico 25/5*, *Studio 50/10*, *Deep Work 90/20*) e possibilità di creare, salvare ed eliminare preset personalizzati.
- **Nascondi nella barra dei menu (Tray)**: tramite il pulsante con l'icona dell'occhio in alto a destra (o `Cmd+W` su macOS), la finestra si nasconde lasciando il timer attivo nella barra dei menu.
- **Statistiche**: obiettivo giornaliero configurabile, riepilogo settimanale, andamento giornaliero degli ultimi 30 giorni raggruppato per settimana e confronto dei preset per tempo Focus e sessioni completate. I tempi sono mostrati in ore:minuti con il suffisso `h`; il confronto tra preset viene registrato da quando la funzione è disponibile.
- **Personalizzazione e audio**: durate configurabili, passaggio automatico alla modalità successiva, notifiche di sistema e 3 suonerie integrate (*Campanello dolce*, *Accordo caldo*, *Triplo ping*) con regolazione del volume e anteprima.
- **Tema scuro e chiaro**: cambio istantaneo tra tema scuro e tema chiaro con salvataggio automatico delle preferenze.
