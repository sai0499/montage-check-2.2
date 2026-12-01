# Montage-Check 2.2 · Solarbau24

[English](README.md) · **Deutsch**

## Installieren und Sprache wechseln

Installieren Sie Node.js 24.22.3 oder eine neuere Version der Reihe 24 mit npm. Beenden Sie eine eventuell laufende Demo und führen Sie im Projektordner die folgenden Befehle aus. Beim Erststart werden n8n 2.49.9 und die Abhängigkeiten des Postfachs installiert. Planen Sie dafür einen Internetzugang, einige Minuten Zeit und rund 5 GB freien Speicher ein.

~~~sh
npm run build
npm start
~~~

Öffnen Sie **http://127.0.0.1:8765**. Oben im Postfach, in der Materialprüfung und im Interviewleitfaden können Sie **English** oder **Deutsch** wählen. Der Browser merkt sich die Auswahl. Beim Wechsel bleiben die geöffnete Nachricht, die Ausführung und der Prüfstatus erhalten. Die nächste Beispielmail wird in der gewählten Sprache zugestellt. Jedes Beispiel hat eine redaktionell übersetzte Fassung. Bei eigenen Lieferantenmails dient der Originaltext als Beleg.

## Die Demo im Interview zeigen

1. **Cölbe · Teillieferung** wählen und auf **Per SMTP einspielen** klicken. Bis Montag werden 24 Module benötigt. Rechtzeitig zugesagt sind 20. Es fehlen vier.
2. **Lieferpositionen und Textbelege** öffnen. Den Satz zur Restlieferung ansehen und die Originalmail als .eml herunterladen. Wechseln Sie bei geöffnetem Ergebnis ins Englische und zurück.
3. Unter **Datenquellen und n8n-Ausführung** die Schritte, den Bestelldatensatz und das Projekt zeigen. Oben öffnet sich die Workflow-Definition in der gewählten Sprache. Der Ausführungslink führt zum ursprünglichen Lauf. n8n verwaltet seine Editor-Menüs und Kontoseiten selbst. Beim ersten Besuch kann es zur Einrichtung eines lokalen Kontos auffordern.
4. **Antwortentwurf** öffnen und **Als geprüft markieren** wählen. Anschließend **Cölbe · korrigierte Zusage** einspielen. Jetzt sind alle 24 Module rechtzeitig zugesagt. **Unklarer Termin** und **Fremder Auftrag** verlangen eine Rückfrage. Bei **Marburg · Teillieferung** fehlen vier von 16 Modulen vor einer anderen Materialfrist.
5. Über die Fußzeile erreichen Sie den **Interviewleitfaden** und die **Materialprüfung**. Dort können Sie in einer unterstützten Lieferformulierung Menge oder Datum ändern.

## Lokale Komponenten

| Komponente | Aufgabe |
| --- | --- |
| SMTP, Nodemailer und Mailparser | Port 2525 empfängt MIME-Nachrichten an einkauf@solarbau24.example. Unter live/fixtures liegen fünf Beispiele je Sprache. |
| Node.js und SQLite | Das Postfach auf Port 8770 speichert Originaldaten, Warteschlange, Versuche, Entscheidungen, Quelldaten und Prüfzeitpunkte in data/inbox.sqlite. Port 8765 dient als Einstieg und stellt die Materialprüfung bereit. |
| n8n | Vier veröffentlichte Workflows decken das Postfach und die Materialprüfung auf Deutsch und Englisch ab. Ein Webhook startet die Extraktion, ruft Bestellung und Projekt per HTTP ab, prüft den Bedarf und gibt die Entscheidung zurück. |
| Test-APIs | Der PDS-Bestelldienst auf Port 8772 und der Pipedrive-Projektdienst auf Port 8771 laufen in eigenen Prozessen. Beispieldatensätze finden Sie unter /orders/MB-208 bzw. /projects/PD-DEMO-08. |
| Regeln und optionales lokales Qwen-Modell | Die Extraktion erfasst Mengen, Termine und Originalbelege. Die Prüfung gleicht jede Position mit dem Text ab und berechnet die Fehlmenge zur Projektfrist. |

**Lokales Modell.** Beenden Sie unter Windows die laufende Demo mit Strg+C. Erzeugen Sie den HTML-Build mit `npm run build` und öffnen Sie **Start-AI.cmd**. Der Erststart lädt llama.cpp für die CPU und Qwen2.5-1.5B-Instruct Q4_K_M und prüft die Prüfsummen. Dafür sind etwa 1,5 GB zusätzlicher Speicher nötig. Wählen Sie anschließend **Lokales Modell** im Postfach. Über MODEL_URL und MODEL_NAME können Sie einen eigenen lokalen Dienst nutzen. GGUF_PATH und LLAMA_SERVER_BIN erlauben einen eigenen Modellstart.

**Protokoll und Wiederholung.** Der SMTP-Dienst speichert jede akzeptierte Nachricht vor der Bestätigung. Eine identische .eml verwendet den vorhandenen Datensatz. Bei derselben Message-ID und abweichendem Inhalt lehnt der Dienst die Nachricht ab. Jede Mail bildet eine Lieferzusage ab. Fehlgeschlagene Prüfungen werden bis zu dreimal versucht. Danach können Sie die Prüfung manuell wiederholen. Nach einem unterbrochenen Aufruf kann n8n eine weitere Ausführung protokollieren. Im Postfach bleibt ein Ergebnis pro Original. Wochentage beziehen sich auf das Maildatum in Europe/Berlin. Unklare Aussagen gehen an den Einkauf. Die Entwurfsfreigabe speichert einen Zeitstempel. Sämtliche Lieferanten, Projekte, Bestellungen und Mails sind fiktiv.

**Prüfen.** Führen Sie nach dem HTML-Build die folgenden Befehle im Projektordner aus. Der zweite Befehl benötigt eine laufende Demo. Er fügt Beispielmails hinzu und markiert einen Entwurf als geprüft. Mit laufendem Modell können Sie **--model** ergänzen.

~~~powershell
npm test
node live/verify.mjs
~~~
