// MF-14 Go arm: stdlib-only implementation of W1-W6.
// Build: go build -o bench-go main.go   Run: ./bench-go <Wn> (from the go/ dir is fine;
// fixtures are resolved relative to the executable, falling back to ./fixtures).
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
)

func fixturesDir() string {
	if exe, err := os.Executable(); err == nil {
		cand := filepath.Join(filepath.Dir(exe), "..", "fixtures")
		if _, err := os.Stat(filepath.Join(cand, "session.jsonl")); err == nil {
			return cand
		}
	}
	return "fixtures"
}

func readLines(name string) []string {
	data, err := os.ReadFile(filepath.Join(fixturesDir(), name))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	var out []string
	for _, l := range strings.Split(string(data), "\n") {
		if strings.TrimSpace(l) != "" {
			out = append(out, l)
		}
	}
	return out
}

type usage struct {
	Input  int `json:"input"`
	Output int `json:"output"`
}
type message struct {
	Provider string `json:"provider"`
	Model    string `json:"model"`
	Usage    *usage `json:"usage"`
}
type sessionEntry struct {
	Type    string   `json:"type"`
	Message *message `json:"message"`
}

func sessionMessages() []message {
	var out []message
	for _, line := range readLines("session.jsonl") {
		var e sessionEntry
		if err := json.Unmarshal([]byte(line), &e); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		if e.Type == "message" && e.Message != nil && e.Message.Usage != nil {
			out = append(out, *e.Message)
		}
	}
	return out
}

type modelRec struct {
	Provider, Model, Context, MaxOut, Thinking, Images string
}

func modelsTable() []modelRec {
	lines := readLines("models.txt")
	var out []modelRec
	for _, l := range lines[1:] {
		f := strings.Fields(l)
		out = append(out, modelRec{f[0], f[1], f[2], f[3], f[4], f[5]})
	}
	return out
}

func pad(v string, w int) string {
	for len(v) < w {
		v += " "
	}
	return v
}

func render(records []modelRec) []string {
	widths := []int{16, 30, 10, 10, 9, 8}
	row := func(cells []string) string {
		parts := make([]string, len(cells))
		for i, c := range cells {
			parts[i] = pad(c, widths[i])
		}
		s := "| " + strings.Join(parts, " | ") + " |"
		if len(s) > 80 {
			s = s[:80]
		}
		return s
	}
	sep := make([]string, len(widths))
	for i, w := range widths {
		sep[i] = strings.Repeat("-", w)
	}
	out := []string{row([]string{"provider", "model", "context", "max-out", "thinking", "images"}), row(sep)}
	for _, r := range records {
		out = append(out, row([]string{r.Provider, r.Model, r.Context, r.MaxOut, r.Thinking, r.Images}))
	}
	return out
}

func fnv1a(text string) string {
	var h uint64 = 14695981039346656037
	for i := 0; i < len(text); i++ {
		h ^= uint64(text[i])
		h *= 1099511628211
	}
	return fmt.Sprintf("%016x", h)
}

func emit(jsonBody string) {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	fmt.Printf("%s,\"rssKiB\":%d}\n", jsonBody[:len(jsonBody)-1], m.Sys/1024)
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: bench-go <Wn>")
		os.Exit(2)
	}
	jb := func(v any) string {
		b, _ := json.Marshal(v)
		return string(b)
	}
	switch os.Args[1] {
	case "W1":
		emit(`{"workload":"W1","name":"pi-model-fit-bench","version":"0.5.0","usage":"bench <W1|W2|W3|W4|W5|W6>"}`)
	case "W2":
		msgs := sessionMessages()
		var ti, to int
		for _, m := range msgs {
			ti += m.Usage.Input
			to += m.Usage.Output
		}
		emit(fmt.Sprintf(`{"workload":"W2","entries":%d,"totalInput":%d,"totalOutput":%d}`, len(msgs), ti, to))
	case "W3":
		type group struct {
			Group  string `json:"group"`
			Count  int    `json:"count"`
			Input  int    `json:"input"`
			Output int    `json:"output"`
		}
		groups := map[string]*group{}
		for _, m := range sessionMessages() {
			key := m.Provider + "/" + m.Model
			g := groups[key]
			if g == nil {
				g = &group{Group: key}
				groups[key] = g
			}
			g.Count++
			g.Input += m.Usage.Input
			g.Output += m.Usage.Output
		}
		keys := make([]string, 0, len(groups))
		for k := range groups {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		ordered := make([]group, 0, len(keys))
		for _, k := range keys {
			ordered = append(ordered, *groups[k])
		}
		emit(fmt.Sprintf(`{"workload":"W3","groups":%s}`, jb(ordered)))
	case "W4":
		recs := modelsTable()
		route := func(r modelRec) string { return r.Provider + "/" + r.Model }
		emit(fmt.Sprintf(`{"workload":"W4","count":%d,"first":%s,"last":%s}`,
			len(recs), jb(route(recs[0])), jb(route(recs[len(recs)-1]))))
	case "W5":
		type row struct {
			Provider string `json:"provider"`
			Model    string `json:"model"`
			Context  int    `json:"context"`
		}
		count := 0
		first := ""
		for _, line := range readLines("models-rows.jsonl") {
			var r row
			if err := json.Unmarshal([]byte(line), &r); err != nil {
				fmt.Fprintln(os.Stderr, err)
				os.Exit(1)
			}
			if r.Provider == "anthropic" && r.Context >= 256000 {
				count++
				if first == "" {
					first = r.Provider + "/" + r.Model
				}
			}
		}
		emit(fmt.Sprintf(`{"workload":"W5","count":%d,"first":%s}`, count, jb(first)))
	case "W6":
		rendered := render(modelsTable())
		emit(fmt.Sprintf(`{"workload":"W6","lines":%d,"checksum":%s}`, len(rendered), jb(fnv1a(strings.Join(rendered, "\n")))))
	default:
		fmt.Fprintln(os.Stderr, "unknown workload "+os.Args[1])
		os.Exit(2)
	}
}
