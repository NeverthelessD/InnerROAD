package main

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func (a *App) handleSave(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kind string `json:"kind"`
		Item Item   `json:"item"`
	}
	if err := readJSON(r, &in); err != nil {
		jsonError(w, 400, "보낸 내용을 읽지 못했어요")
		return
	}
	it, err := a.store.Save(in.Kind, in.Item)
	if err != nil {
		jsonError(w, 400, err.Error())
		return
	}
	writeJSON(w, map[string]any{"ok": true, "item": it, "rev": a.store.Rev()})
}

func (a *App) handleDelete(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kind string `json:"kind"`
		ID   string `json:"id"`
	}
	if err := readJSON(r, &in); err != nil {
		jsonError(w, 400, "보낸 내용을 읽지 못했어요")
		return
	}
	removed, err := a.store.Delete(in.Kind, in.ID)
	if err != nil {
		jsonError(w, 400, err.Error())
		return
	}
	writeJSON(w, map[string]any{"ok": true, "removed": removed, "rev": a.store.Rev()})
}

func (a *App) handleRestoreItems(w http.ResponseWriter, r *http.Request) {
	var in map[string][]Item
	if err := readJSON(r, &in); err != nil {
		jsonError(w, 400, "보낸 내용을 읽지 못했어요")
		return
	}
	if err := a.store.Restore(in); err != nil {
		jsonError(w, 500, "되돌리지 못했어요")
		return
	}
	writeJSON(w, map[string]any{"ok": true, "rev": a.store.Rev()})
}

func (a *App) handleTopics(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Topics []string `json:"topics"`
	}
	if err := readJSON(r, &in); err != nil {
		jsonError(w, 400, "보낸 내용을 읽지 못했어요")
		return
	}
	if err := a.store.SetTopics(in.Topics); err != nil {
		jsonError(w, 500, "주제를 저장하지 못했어요")
		return
	}
	writeJSON(w, map[string]any{"ok": true, "rev": a.store.Rev()})
}

// handleBackup: 모든 기록을 한 파일(JSON)로 돌려줘요 — 화면이 맥의 저장 창으로 원하는 곳에 저장해요
func (a *App) handleBackup(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-File-Name", "InnerROAD-백업-"+time.Now().Format("2006-01-02")+".json")
	w.Write(a.store.Backup())
}

func (a *App) handleImport(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Path string `json:"path"`
	}
	if err := readJSON(r, &in); err != nil || in.Path == "" {
		jsonError(w, 400, "백업 파일을 골라 주세요")
		return
	}
	msg, err := a.store.Import(in.Path)
	if err != nil {
		jsonError(w, 400, err.Error())
		return
	}
	writeJSON(w, map[string]any{"ok": true, "message": msg, "rev": a.store.Rev()})
}

// handleSmoke: 맥 빌드 서버 시험이 화면 안에서 일어난 일(글자 인식 결과 등)을 기록으로 받아요
func (a *App) handleSmoke(w http.ResponseWriter, r *http.Request) {
	var in map[string]any
	readJSON(r, &in)
	b, _ := json.Marshal(in)
	f, err := os.OpenFile(filepath.Join(a.support, "smoke.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err == nil {
		f.Write(append(b, '\n'))
		f.Close()
	}
	_ = strings.TrimSpace
	writeJSON(w, map[string]any{"ok": true})
}
