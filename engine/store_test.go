package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestStoreFlow(t *testing.T) {
	dir := t.TempDir()
	s := NewStore(dir)
	if _, err := s.Save("quotes", Item{"text": "문장"}); err == nil {
		t.Fatal("책 없이 문장을 넣으면 안 돼요")
	}
	b, err := s.Save("books", Item{"title": "팡세", "author": "파스칼"})
	if err != nil {
		t.Fatal(err)
	}
	bid := b["id"].(string)
	q, err := s.Save("quotes", Item{"bookId": bid, "text": "사람의 모든 불행은 방 안에 조용히 머물지 못하는 데서 온다.", "topics": []any{"고독", " 고독 ", "쉼"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(s.topics) != 2 {
		t.Fatalf("주제 %v", s.topics)
	}
	m, _ := s.Save("meds", Item{"bookId": bid, "quoteId": q["id"], "text": "조용한 방 — 마 6:6"})
	if _, err := s.Save("meds", Item{"bookId": bid, "text": "  "}); err == nil {
		t.Fatal("빈 묵상")
	}
	// 고치기: created 는 그대로
	m2, _ := s.Save("meds", Item{"id": m["id"], "bookId": bid, "quoteId": q["id"], "text": "고친 묵상"})
	if m2["created"] != m["created"] || len(s.meds) != 1 {
		t.Fatal("고치기가 새로 넣기가 됐어요")
	}
	// 다시 읽어도 같아요
	s2 := NewStore(dir)
	if len(s2.books) != 1 || len(s2.quotes) != 1 || len(s2.meds) != 1 || s2.meds[0]["text"] != "고친 묵상" {
		t.Fatalf("다시 읽기 %v", s2.Summary())
	}
	// 문장을 지우면 묵상은 남고 quoteId 만 빠져요
	rm, _ := s.Delete("quotes", q["id"].(string))
	if len(s.meds) != 1 || s.meds[0]["quoteId"] != nil || len(rm["quotes"]) != 1 {
		t.Fatal("문장 지우기")
	}
	s.Restore(rm)
	if len(s.quotes) != 1 || s.meds[0]["quoteId"] != q["id"] {
		t.Fatal("문장 되돌리기에 묵상 연결도 돌아와야 해요")
	}
	s.Delete("quotes", q["id"].(string))
	// 책을 지우면 함께 지워지고, 되돌리기로 살아나요
	rm, _ = s.Delete("books", bid)
	if len(s.books)+len(s.meds) != 0 || len(rm["meds"]) != 1 {
		t.Fatal("책 지우기")
	}
	if err := s.Restore(rm); err != nil || len(s.books) != 1 || len(s.meds) != 1 {
		t.Fatal("되돌리기")
	}
	// 백업 → 불러오기
	bk := filepath.Join(dir, "bk.json")
	os.WriteFile(bk, s.Backup(), 0o644)
	s.Delete("books", bid)
	if _, err := s.Import(bk); err != nil || len(s.books) != 1 {
		t.Fatalf("불러오기 %v", err)
	}
	os.WriteFile(bk, []byte("{}"), 0o644)
	if _, err := s.Import(bk); err == nil {
		t.Fatal("백업이 아닌 파일")
	}
	// 망가진 data.json → 옆에 남기고 백업으로 시작
	os.WriteFile(filepath.Join(dir, "data.json"), []byte("{망가짐"), 0o644)
	s3 := NewStore(dir)
	if len(s3.books) != 1 {
		t.Fatalf("백업으로 시작하지 못함: %s", s3.Summary())
	}
	if m, _ := filepath.Glob(filepath.Join(dir, "data.json.broken-*")); len(m) != 1 {
		t.Fatal("망가진 파일을 남기지 않음")
	}
}
