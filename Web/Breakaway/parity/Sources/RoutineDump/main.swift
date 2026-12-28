import RoutineKit
let forms:[[(SectionType,Int)]]=[
 [(.intro,1),(.verse,2),(.preChorus,1),(.chorus,2),(.breakdown,1),(.drop,2),(.outro,1)],
 [(.intro,1),(.verse,1),(.preChorus,1),(.chorus,2),(.bridge,1),(.verse,1),(.chorus,2),(.outro,1)],
 [(.intro,1),(.verse,2),(.chorus,2),(.breakdown,1),(.preChorus,1),(.drop,3),(.outro,1)],
 [(.intro,1),(.preChorus,1),(.drop,2),(.verse,2),(.breakdown,1),(.chorus,3),(.outro,1)]]
let roles:[SongRole?]=[nil,.warmup,.jumps,.run,.climb,.sprint,.recovery,.arms,.cooldown]
let g=RoutineGenerator()
for (fi,f) in forms.enumerated(){ for role in roles { for sk in SkillTier.allCases { for d in 0..<5 { for seed in 0..<12 {
 var c=0; var s:[Section]=[]; for (t,n) in f { s.append(Section(type:t,startCount:c,counts:n*32)); c+=n*32 }
 let bpm = seed%2==0 ? 104.0 : 126.0
 let q=RoutineRequest(trackKey:"breakaway:é\(seed)-\(fi)",bpm:bpm,sections:s,confidence:seed%3==0 ? .prior : .learned,skillLevel:sk,intensity:IntensityDial(Double(d)*0.25),seed:UInt64(seed*7919),classRole:role)
 let r=g.generate(q)
 print("\(fi)|\(role?.rawValue ?? "-")|\(sk.rawValue)|\(d)|\(seed)|"+r.events.map{e in "\(e.startCount),\(e.counts),\(e.move.name),"+e.cues.map{"\($0.type.rawValue)@\($0.atCount):\($0.text)"}.joined(separator:"+")}.joined(separator:";"))
}}}}}
