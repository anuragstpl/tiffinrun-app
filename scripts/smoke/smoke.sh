#!/usr/bin/env bash
# Smoke test on an emulator: the title and city, each phase of a day, two full days with the
# autopilot (on time, with a note), a day with three slips (the complaint screen), the menus.
PKG=com.anuragstpl.tiffinrun
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,80)})"
js "(async()=>{__g.go.hub(); await new Promise(r=>setTimeout(r,2000)); return __g.text().slice(0,200)})()"
shot 02-hub
js "__g.autoDay('story',0,'briefing')"
shot 03-briefing
js "__g.autoDay('story',0,'pickup')"
shot 04-pickup
js "__g.autoDay('story',0,'sort')"
shot 05-sort
js "__g.autoDay('story',0,'train')"
shot 06-train
js "__g.autoDay('story',0,'road:9000')"
shot 07-road
echo "== a full day"
js "__g.autoDay('story',0)"
shot 08-results
js "(async()=>{document.querySelector('.notecard')?.click(); await new Promise(r=>setTimeout(r,1200)); return __g.text().slice(0,200)})()"
shot 09-note
echo "== a second full day"
js "__g.autoDay('story',0)"
shot 10-results-2
echo "== a day with slips"
js "__g.autoDay('story',3)"
shot 11-complaint
js "(async()=>{__g.go.crew(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,160)})()"
shot 12-crew
js "(async()=>{__g.go.more(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,160)})()"
shot 13-more
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,1500)); return __g.core('state',{})})()"
shot 14-title
finish
