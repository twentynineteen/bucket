//! One HTTP client for the Sprout Video API.
//!
//! Every Sprout request used to build its own `reqwest::Client`, and a new
//! client means a new connection pool: each call paid a TCP connect and a TLS
//! handshake before the request itself. The batch poster frame editor fetches
//! one video after another, so that cost landed on every row. Managed by
//! Tauri at startup and borrowed by the Sprout commands, this client keeps
//! idle connections pooled, and back-to-back requests reuse one connection.
//!
//! Per-request deadlines stay with each command, set on the request rather
//! than the client, because a folder listing and a poster frame upload do not
//! deserve the same one.

use reqwest::Client;
use std::time::Duration;

/// The client shared by the Sprout commands. Cheap to borrow: `reqwest::Client`
/// is a handle onto a shared pool.
pub struct SproutHttp {
    client: Client,
}

impl SproutHttp {
    /// Builds the client. Fails only when the TLS backend cannot initialise,
    /// which is a broken install rather than a runtime condition.
    pub fn new() -> Result<Self, reqwest::Error> {
        let client = Client::builder()
            // A connect that has not completed is not a request making progress.
            .connect_timeout(Duration::from_secs(30))
            // A wedged socket surfaces as a transport error rather than a hang.
            .tcp_keepalive(Duration::from_secs(30))
            // Long enough to span a batch of row fetches with pauses between.
            .pool_idle_timeout(Duration::from_secs(90))
            .build()?;
        Ok(Self { client })
    }

    pub fn client(&self) -> &Client {
        &self.client
    }
}

#[cfg(test)]
mod tests {
    use super::SproutHttp;

    #[test]
    fn builds_a_client() {
        assert!(SproutHttp::new().is_ok());
    }
}
