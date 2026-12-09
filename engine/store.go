package main

// 기록 보관함 — 책(서랍) · 책 내용 정리 · 밑줄 그은 문장 · 묵상
//
// 모든 기록은 ~/Library/Application Support/InnerROAD/data.json 한 파일에 있어요 (이 맥 밖으로 나가지 않아요).
// 화면(JS)이 거의 모든 계산(주제별 · 성경 구절 · 읽기 기록 · 오늘 꺼내 볼 문장)을 하고, 엔진은 안전하게 보관만 해요.
//   - 저장할 때마다 data.json 을 통째로 새로 써요(임시 파일 → 이름 바꾸기, 반쯤 쓴 파일이 남지 않게)
//   - 하루에 한 번 backups/data-날짜.json 으로 복사해 두고 14개까지 보관해요
//   - 지운 것은 화면에서 '되돌리기'로 바로 살릴 수 있게 지운 내용을 돌려줘요

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type Item = map[string]any

var kinds = []string{"books", "chapters", "quotes", "meds"}

type Store struct {
	mu      sync.Mutex
	dir     string
	rev     int64
	books   []Item
	chaps   []Item
	quotes  []Item
	meds    []Item
	topics  []string
	lastBak string
}

type dataFile struct {
	Version  int      `json:"version"`
	Saved    string   `json:"saved"`
	App      string   `json:"app"`
	Books    []Item   `json:"books"`
	Chapters []Item   `json:"chapters"`
	Quotes   []Item   `json:"quotes"`
	Meds     []Item   `json:"meds"`
	Topics   []string `json:"topics"`
}

func NewStore(dir string) *Store {
	s := &Store{dir: dir, rev: time.Now().UnixMilli()}
	if err := s.load(); err != nil {
		log.Printf("기록을 읽지 못했어요: %v", err)
	}
	return s
}

func (s *Store) path() string       { return filepath.Join(s.dir, "data.json") }
func (s *Store) backupDir() string  { return filepath.Join(s.dir, "backups") }
func nowMs() int64                  { return time.Now().UnixMilli() }
func str(it Item, k string) string  { v, _ := it[k].(string); return strings.TrimSpace(v) }

func (s *Store) list(kind string) *[]Item {
	switch kind {
	case "books":
		return &s.books
	case "chapters":
		return &s.chaps
	case "quotes":
		return &s.quotes
	case "meds":
		return &s.meds
	}
	return nil
}

func (s *Store) load() error {
	b, err := os.ReadFile(s.path())
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var d dataFile
	if err := json.Unmarshal(b, &d); err != nil {
		// 망가진 파일은 지우지 않고 옆에 남겨 두고, 가장 최근 백업으로 시작해요
		bad := s.path() + ".broken-" + time.Now().Format("20060102-150405")
		os.Rename(s.path(), bad)
		log.Printf("data.json 이 망가져서 %s 로 옮겼어요: %v", filepath.Base(bad), err)
		if last := s.latestBackup(); last != "" {
			if b2, err2 := os.ReadFile(last); err2 == nil && json.Unmarshal(b2, &d) == nil {
				log.Printf("백업 %s 로 시작해요", filepath.Base(last))
				s.apply(d)
				s.persist()
				return nil
			}
		}
		return err
	}
	s.apply(d)
	return nil
}

func (s *Store) apply(d dataFile) {
	clean := func(in []Item) []Item {
		out := make([]Item, 0, len(in))
		for _, it := range in {
			if it != nil && str(it, "id") != "" {
				out = append(out, it)
			}
		}
		return out
	}
	s.books, s.chaps, s.quotes, s.meds = clean(d.Books), clean(d.Chapters), clean(d.Quotes), clean(d.Meds)
	s.topics = append([]string{}, d.Topics...)
}

func (s *Store) snapshot() dataFile {
	return dataFile{Version: 1, Saved: time.Now().Format(time.RFC3339), App: "InnerROAD " + build,
		Books: s.books, Chapters: s.chaps, Quotes: s.quotes, Meds: s.meds, Topics: s.topics}
}

func (s *Store) persist() error {
	os.MkdirAll(s.dir, 0o755)
	b, err := json.MarshalIndent(s.snapshot(), "", " ")
	if err != nil {
		return err
	}
	tmp := s.path() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmp, s.path()); err != nil {
		return err
	}
	s.rev++
	s.dailyBackup(b)
	return nil
}

func (s *Store) dailyBackup(b []byte) {
	day := time.Now().Format("2006-01-02")
	if s.lastBak == day {
		return
	}
	os.MkdirAll(s.backupDir(), 0o755)
	p := filepath.Join(s.backupDir(), "data-"+day+".json")
	if _, err := os.Stat(p); err != nil {
		writeFileAtomic(p, b, 0o644)
	}
	s.lastBak = day
	files, _ := filepath.Glob(filepath.Join(s.backupDir(), "data-*.json"))
	sort.Strings(files)
	for len(files) > 14 {
		os.Remove(files[0])
		files = files[1:]
	}
}

func (s *Store) latestBackup() string {
	files, _ := filepath.Glob(filepath.Join(s.backupDir(), "data-*.json"))
	sort.Strings(files)
	if len(files) == 0 {
		return ""
	}
	return files[len(files)-1]
}

// ---------------------------------------------------------------- 읽기

func (s *Store) Data() map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	return map[string]any{"books": s.books, "chapters": s.chaps, "quotes": s.quotes, "meds": s.meds, "topics": s.topics, "rev": s.rev}
}

func (s *Store) Rev() int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.rev
}

func (s *Store) Summary() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return fmt.Sprintf("책 %d권 · 정리 %d · 문장 %d · 묵상 %d", len(s.books), len(s.chaps), len(s.quotes), len(s.meds))
}

func (s *Store) Backup() []byte {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, _ := json.MarshalIndent(s.snapshot(), "", " ")
	return b
}

// ---------------------------------------------------------------- 쓰기

const maxText = 200_000

func (s *Store) find(kind, id string) (int, Item) {
	l := s.list(kind)
	for i, it := range *l {
		if str(it, "id") == id {
			return i, it
		}
	}
	return -1, nil
}

// Save 는 새 기록을 넣거나 같은 id 의 기록을 바꿔요. 화면이 보낸 칸은 그대로 두고 id · 만든 때 · 고친 때만 엔진이 정해요.
func (s *Store) Save(kind string, in Item) (Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	l := s.list(kind)
	if l == nil {
		return nil, fmt.Errorf("알 수 없는 종류예요: %s", kind)
	}
	if in == nil {
		return nil, errors.New("저장할 내용이 없어요")
	}
	if b, _ := json.Marshal(in); len(b) > maxText {
		return nil, errors.New("글이 너무 길어요. 나눠서 넣어 주세요")
	}
	switch kind {
	case "books":
		if str(in, "title") == "" {
			return nil, errors.New("책 제목을 적어 주세요")
		}
	case "quotes", "meds", "chapters":
		bid := str(in, "bookId")
		if bid == "" {
			return nil, errors.New("어느 책 서랍에 넣을지 골라 주세요")
		}
		if i, _ := s.find("books", bid); i < 0 {
			return nil, errors.New("그 책 서랍을 찾지 못했어요")
		}
		if kind == "quotes" && str(in, "text") == "" {
			return nil, errors.New("문장을 적어 주세요")
		}
		if kind == "meds" && str(in, "text") == "" {
			return nil, errors.New("묵상을 적어 주세요")
		}
	}
	now := nowMs()
	id := str(in, "id")
	out := Item{}
	for k, v := range in {
		out[k] = v
	}
	if id != "" {
		if i, old := s.find(kind, id); i >= 0 {
			if c, ok := old["created"]; ok {
				out["created"] = c
			}
			out["updated"] = now
			(*l)[i] = out
			return out, s.persist()
		}
	} else {
		id = randID(8)
	}
	out["id"] = id
	if _, ok := out["created"]; !ok {
		out["created"] = now
	}
	out["updated"] = now
	*l = append(*l, out)
	if kind == "quotes" {
		s.addTopics(out["topics"])
	}
	return out, s.persist()
}

func (s *Store) addTopics(v any) {
	arr, _ := v.([]any)
	for _, t := range arr {
		name, _ := t.(string)
		name = strings.TrimSpace(name)
		if name == "" {
			continue
		}
		found := false
		for _, x := range s.topics {
			if x == name {
				found = true
				break
			}
		}
		if !found {
			s.topics = append(s.topics, name)
		}
	}
}

// SetTopics 는 주제 서랍 목록(순서)을 바꿔요
func (s *Store) SetTopics(t []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []string{}
	seen := map[string]bool{}
	for _, x := range t {
		x = strings.TrimSpace(x)
		if x != "" && !seen[x] && len([]rune(x)) <= 20 {
			seen[x] = true
			out = append(out, x)
		}
	}
	s.topics = out
	return s.persist()
}

// Delete 는 기록을 지우고 지운 것들을 돌려줘요 (책을 지우면 그 책의 정리 · 문장 · 묵상도 함께)
func (s *Store) Delete(kind, id string) (map[string][]Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	l := s.list(kind)
	if l == nil {
		return nil, fmt.Errorf("알 수 없는 종류예요: %s", kind)
	}
	i, it := s.find(kind, id)
	if i < 0 {
		return nil, errors.New("이미 지워졌어요")
	}
	removed := map[string][]Item{kind: {it}}
	*l = append((*l)[:i:i], (*l)[i+1:]...)
	drop := func(k string, keep func(Item) bool) {
		ll := s.list(k)
		n := (*ll)[:0:0]
		for _, x := range *ll {
			if keep(x) {
				n = append(n, x)
			} else {
				removed[k] = append(removed[k], x)
			}
		}
		*ll = n
	}
	switch kind {
	case "books":
		for _, k := range []string{"chapters", "quotes", "meds"} {
			drop(k, func(x Item) bool { return str(x, "bookId") != id })
		}
	case "quotes":
		// 문장에 붙인 묵상은 지우지 않고 책의 묵상으로 남겨요
		for _, m := range s.meds {
			if str(m, "quoteId") == id {
				before := Item{}
				for k, v := range m {
					before[k] = v
				}
				removed["meds"] = append(removed["meds"], before) // 되돌리기 하면 다시 이 문장에 붙어요
				delete(m, "quoteId")
			}
		}
	}
	return removed, s.persist()
}

// Restore 는 '되돌리기': 지웠던 기록을 그대로 다시 넣어요
func (s *Store) Restore(items map[string][]Item) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, k := range kinds {
		l := s.list(k)
		for _, it := range items[k] {
			if str(it, "id") == "" {
				continue
			}
			if i, _ := s.find(k, str(it, "id")); i >= 0 {
				(*l)[i] = it
			} else {
				*l = append(*l, it)
			}
		}
	}
	return s.persist()
}

// Import 는 백업 파일로 모든 기록을 바꿔요. 바꾸기 전 기록은 backups/before-import-시각.json 에 남겨요.
func (s *Store) Import(path string) (string, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return "", errors.New("백업 파일을 열지 못했어요")
	}
	var d dataFile
	if err := json.Unmarshal(b, &d); err != nil || d.Version < 1 {
		return "", errors.New("InnerROAD 백업 파일이 아니에요")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	os.MkdirAll(s.backupDir(), 0o755)
	cur, _ := json.MarshalIndent(s.snapshot(), "", " ")
	writeFileAtomic(filepath.Join(s.backupDir(), "before-import-"+time.Now().Format("20060102-150405")+".json"), cur, 0o644)
	s.apply(d)
	if err := s.persist(); err != nil {
		return "", err
	}
	return fmt.Sprintf("책 %d권, 문장 %d개, 묵상 %d개를 불러왔어요", len(s.books), len(s.quotes), len(s.meds)), nil
}
