// MF-14 Rust arm: std-only implementation of W1-W6 (single file, no Cargo deps).
// Rust std has no JSON parser, so JSONL fields are extracted with a small scanner
// over the fixed generator format — this hand-rolled parsing cost is part of the
// measured native-arm cost. Build: rustc -O -o bench-rust main.rs
use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::exit;

fn fixtures_dir() -> PathBuf {
    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            let cand = dir.join("..").join("fixtures");
            if cand.join("session.jsonl").exists() {
                return cand;
            }
        }
    }
    PathBuf::from("fixtures")
}

fn read_lines(name: &str) -> Vec<String> {
    let path = fixtures_dir().join(name);
    let text = fs::read_to_string(&path).unwrap_or_else(|e| {
        eprintln!("{e}");
        exit(1);
    });
    text.lines().filter(|l| !l.trim().is_empty()).map(|l| l.to_string()).collect()
}

// Scanner for the fixed fixture format: `"key":"value"` strings and `"key":123` ints.
// Keys appear exactly once per line in generator output (message.provider/model,
// usage.input/output), except type which is checked separately.
fn str_field(line: &str, key: &str) -> String {
    let needle = format!("\"{key}\":\"");
    let start = match line.find(&needle) {
        Some(i) => i + needle.len(),
        None => return String::new(),
    };
    let rest = &line[start..];
    let end = rest.find('"').unwrap_or(rest.len());
    rest[..end].to_string()
}

fn int_field(line: &str, key: &str) -> i64 {
    let needle = format!("\"{key}\":");
    let start = match line.find(&needle) {
        Some(i) => i + needle.len(),
        None => return 0,
    };
    let rest = &line[start..];
    let end = rest.find(|c: char| !c.is_ascii_digit() && c != '-').unwrap_or(rest.len());
    rest[..end].parse::<i64>().unwrap_or(0)
}

struct Msg {
    provider: String,
    model: String,
    input: i64,
    output: i64,
}

fn session_messages() -> Vec<Msg> {
    let mut out = Vec::new();
    for line in read_lines("session.jsonl") {
        if str_field(&line, "type") != "message" {
            continue;
        }
        out.push(Msg {
            provider: str_field(&line, "provider"),
            model: str_field(&line, "model"),
            input: int_field(&line, "input"),
            output: int_field(&line, "output"),
        });
    }
    out
}

struct Rec {
    provider: String,
    model: String,
    context: String,
    max_out: String,
    thinking: String,
    images: String,
}

fn models_table() -> Vec<Rec> {
    let lines = read_lines("models.txt");
    lines[1..]
        .iter()
        .map(|l| {
            let f: Vec<&str> = l.split_whitespace().collect();
            Rec {
                provider: f[0].into(),
                model: f[1].into(),
                context: f[2].into(),
                max_out: f[3].into(),
                thinking: f[4].into(),
                images: f[5].into(),
            }
        })
        .collect()
}

fn pad(v: &str, w: usize) -> String {
    let mut s = v.to_string();
    while s.len() < w {
        s.push(' ');
    }
    s
}

fn render(records: &[Rec]) -> Vec<String> {
    let widths = [16usize, 30, 10, 10, 9, 8];
    let row = |cells: [&str; 6]| -> String {
        let parts: Vec<String> = cells.iter().enumerate().map(|(i, c)| pad(c, widths[i])).collect();
        let s = format!("| {} |", parts.join(" | "));
        s.chars().take(80).collect()
    };
    let sep: Vec<String> = widths.iter().map(|w| "-".repeat(*w)).collect();
    let sep_refs: [&str; 6] = [sep[0].as_str(), sep[1].as_str(), sep[2].as_str(), sep[3].as_str(), sep[4].as_str(), sep[5].as_str()];
    let mut out = vec![row(["provider", "model", "context", "max-out", "thinking", "images"]), row(sep_refs)];
    for r in records {
        out.push(row([&r.provider, &r.model, &r.context, &r.max_out, &r.thinking, &r.images]));
    }
    out
}

fn fnv1a(text: &str) -> String {
    let mut h: u64 = 14695981039346656037;
    for b in text.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(1099511628211);
    }
    format!("{h:016x}")
}

fn rss_kib() -> u64 {
    // VmHWM: peak resident set size reported by the kernel for this process.
    if let Ok(status) = fs::read_to_string("/proc/self/status") {
        for line in status.lines() {
            if let Some(rest) = line.strip_prefix("VmHWM:") {
                return rest.split_whitespace().next().and_then(|v| v.parse().ok()).unwrap_or(0);
            }
        }
    }
    0
}

fn emit(body: String) {
    println!("{},\"rssKiB\":{}}}", &body[..body.len() - 1], rss_kib());
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: bench-rust <Wn>");
        exit(2);
    }
    match args[1].as_str() {
        "W1" => emit(r#"{"workload":"W1","name":"pi-model-fit-bench","version":"0.5.0","usage":"bench <W1|W2|W3|W4|W5|W6>"}"#.to_string()),
        "W2" => {
            let msgs = session_messages();
            let (mut ti, mut to) = (0i64, 0i64);
            for m in &msgs {
                ti += m.input;
                to += m.output;
            }
            emit(format!(r#"{{"workload":"W2","entries":{},"totalInput":{},"totalOutput":{}}}"#, msgs.len(), ti, to));
        }
        "W3" => {
            let mut groups: BTreeMap<String, (i64, i64, i64)> = BTreeMap::new();
            for m in session_messages() {
                let g = groups.entry(format!("{}/{}", m.provider, m.model)).or_insert((0, 0, 0));
                g.0 += 1;
                g.1 += m.input;
                g.2 += m.output;
            }
            let parts: Vec<String> = groups
                .iter()
                .map(|(k, (c, i, o))| format!(r#"{{"group":"{}","count":{},"input":{},"output":{}}}"#, k, c, i, o))
                .collect();
            emit(format!(r#"{{"workload":"W3","groups":[{}]}}"#, parts.join(",")));
        }
        "W4" => {
            let recs = models_table();
            let route = |r: &Rec| format!("{}/{}", r.provider, r.model);
            emit(format!(r#"{{"workload":"W4","count":{},"first":"{}","last":"{}"}}"#, recs.len(), route(&recs[0]), route(recs.last().unwrap())));
        }
        "W5" => {
            let mut count = 0i64;
            let mut first = String::new();
            for line in read_lines("models-rows.jsonl") {
                let provider = str_field(&line, "provider");
                let context = int_field(&line, "context");
                if provider == "anthropic" && context >= 256000 {
                    count += 1;
                    if first.is_empty() {
                        first = format!("{}/{}", provider, str_field(&line, "model"));
                    }
                }
            }
            emit(format!(r#"{{"workload":"W5","count":{},"first":"{}"}}"#, count, first));
        }
        "W6" => {
            let rendered = render(&models_table());
            emit(format!(r#"{{"workload":"W6","lines":{},"checksum":"{}"}}"#, rendered.len(), fnv1a(&rendered.join("\n"))));
        }
        other => {
            eprintln!("unknown workload {other}");
            exit(2);
        }
    }
}
