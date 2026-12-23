import SwiftUI

/// First-launch explainer: what the app does, what it'll ask for, and the two power moves
/// (library analysis + calibration). Three swipes, one button.
struct OnboardingView: View {
    @Environment(\.dismiss) private var dismiss
    static let defaultsKey = "onboarded_v1"

    var body: some View {
        TabView {
            page(icon: "figure.indoor.cycle",
                 title: "Your music.\nYour instructor.",
                 text: "TempoSync turns any playlist into a coached spin class. Moves, sprints, and recovery, choreographed to every song's beat, right on your handlebars.")
            page(icon: "music.note.list",
                 title: "It needs two things",
                 text: "Access to Apple Music, to see what's playing and queue your class. That's it. Your audio never leaves your phone. To look up a song's tempo, the app may send its title and artist to Deezer and GetSongBPM.")
            VStack(spacing: 24) {
                Image(systemName: "waveform.badge.magnifyingglass")
                    .font(.system(size: 64)).foregroundStyle(.tint)
                Text("Two power moves").font(Theme.black(28)).multilineTextAlignment(.center)
                Text("**Analyze my library** (Settings) measures every downloaded song from its own audio.\n\n**Calibrate a playlist** listens to one out-loud playthrough and learns each song's real drops and choruses for good.")
                    .multilineTextAlignment(.center).foregroundStyle(.secondary)
                Button {
                    UserDefaults.standard.set(true, forKey: Self.defaultsKey)
                    dismiss()
                } label: {
                    Text("Let's ride").font(.headline).frame(maxWidth: 260)
                }
                .buttonStyle(.borderedProminent)
            }
            .padding(32)
        }
        .tabViewStyle(.page)
        .interactiveDismissDisabled()
    }

    private func page(icon: String, title: String, text: String) -> some View {
        VStack(spacing: 24) {
            Image(systemName: icon).font(.system(size: 64)).foregroundStyle(.tint)
            Text(title).font(Theme.black(28)).multilineTextAlignment(.center)
            Text(text).font(Theme.regular(16)).multilineTextAlignment(.center).foregroundStyle(.secondary)
        }
        .padding(32)
    }
}
