#!/usr/bin/env bash
# Store screenshots (1080x1920, no banner): title, city, pickup with a route, sorting, a handoff
# on the train, the delivery run, results with a note.
PKG=com.anuragstpl.tiffinrun
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
source "$(dirname "$0")/${STORE_HEAD:-store-head.sh}"
store_setup
# play a few days first so the city and album have something in them
js "__g.autoDay('story',0)"
js "__g.autoDay('story',0)"
js "__g.autoDay('story',0)"
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,1500)); return 'ok'})()"
sshot 1-title 1
js "__g.autoDay('story',0,'pickup')"
sshot 2-pickup 1
js "__g.autoDay('story',0,'sort')"
sshot 3-sort 0.2
js "__g.autoDay('story',0,'train')"
sshot 4-train 0.6
js "__g.autoDay('story',0,'road:10500')"
sshot 5-delivery 0
js "__g.autoDay('story',0)"
sshot 6-results 1
js "(async()=>{document.querySelector('.notecard')?.click(); await new Promise(r=>setTimeout(r,1200)); return 'ok'})()"
sshot 7-note 1
js "(async()=>{__g.go.hub(); await new Promise(r=>setTimeout(r,1500)); return 'ok'})()"
sshot 8-city 1
finish
