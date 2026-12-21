//! Bucket's third-party credentials, kept in the macOS Keychain.
//!
//! All of them live in one Keychain item, as JSON. One item means a save either
//! happens or does not, and macOS asks for access once rather than per secret.
//!
//! Errors never carry a stored value: they reach the webview, and may be logged.

use serde::{Deserialize, Serialize};

const SERVICE: &str = "com.bucket-app.dev";
const ACCOUNT: &str = "api-credentials";

/// The secrets themselves. Deliberately not `Debug`, so they cannot be logged
/// by accident.
#[derive(Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Credentials {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sprout_video: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trello: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trello_token: Option<String>,
}

impl Credentials {
    /// These credentials with `changes` applied. An absent field is left as it
    /// was, so a caller that never loaded a secret cannot erase it. An empty
    /// string removes the secret.
    fn with(&self, changes: &Credentials) -> Credentials {
        fn field(current: &Option<String>, change: &Option<String>) -> Option<String> {
            match change {
                None => current.clone(),
                Some(value) if value.is_empty() => None,
                Some(value) => Some(value.clone()),
            }
        }
        Credentials {
            sprout_video: field(&self.sprout_video, &changes.sprout_video),
            trello: field(&self.trello, &changes.trello),
            trello_token: field(&self.trello_token, &changes.trello_token),
        }
    }
}

/// Somewhere that holds one secret blob.
trait SecretStore {
    fn get(&self) -> Result<Option<Vec<u8>>, String>;
    fn set(&self, secret: &[u8]) -> Result<(), String>;
    fn delete(&self) -> Result<(), String>;
}

fn read_from(store: &dyn SecretStore) -> Result<Credentials, String> {
    match store.get()? {
        None => Ok(Credentials::default()),
        // serde's own message can quote the input, so it is not passed on.
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| {
            format!(
                "Bucket's saved credentials are damaged. Delete the \"{SERVICE}\" item in Keychain Access, then enter them again"
            )
        }),
    }
}

fn update_in(store: &dyn SecretStore, changes: &Credentials) -> Result<Credentials, String> {
    let current = read_from(store)?;
    let updated = current.with(changes);
    if updated == current {
        return Ok(current);
    }

    if updated == Credentials::default() {
        store.delete()?;
    } else {
        let bytes = serde_json::to_vec(&updated)
            .map_err(|_| "Could not prepare the credentials for saving".to_string())?;
        store.set(&bytes)?;
    }

    // The webview removes the plaintext copy once this returns, so prove the
    // Keychain holds the new values rather than trusting its success code.
    if read_from(store)? != updated {
        return Err("The Keychain did not keep the saved credentials".to_string());
    }
    Ok(updated)
}

/// Every stored credential. None stored is not an error.
pub fn read() -> Result<Credentials, String> {
    read_from(&platform::store()?)
}

/// Applies `changes` (see [`Credentials::with`]) and returns what is now stored.
pub fn update(changes: &Credentials) -> Result<Credentials, String> {
    update_in(&platform::store()?, changes)
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{SecretStore, ACCOUNT, SERVICE};
    use security_framework::base::Error;
    use security_framework::os::macos::keychain::SecKeychain;

    /// `errSecItemNotFound`
    const ITEM_NOT_FOUND: i32 = -25300;

    pub struct Keychain(pub SecKeychain);

    pub fn store() -> Result<Keychain, String> {
        SecKeychain::default()
            .map(Keychain)
            .map_err(|e| describe("open", e))
    }

    fn describe(action: &str, error: Error) -> String {
        format!("Could not {action} the macOS Keychain: {error}")
    }

    impl SecretStore for Keychain {
        fn get(&self) -> Result<Option<Vec<u8>>, String> {
            match self.0.find_generic_password(SERVICE, ACCOUNT) {
                Ok((secret, _)) => Ok(Some(secret.as_ref().to_vec())),
                Err(e) if e.code() == ITEM_NOT_FOUND => Ok(None),
                Err(e) => Err(describe("read", e)),
            }
        }

        fn set(&self, secret: &[u8]) -> Result<(), String> {
            self.0
                .set_generic_password(SERVICE, ACCOUNT, secret)
                .map_err(|e| describe("write to", e))
        }

        fn delete(&self) -> Result<(), String> {
            match self.0.find_generic_password(SERVICE, ACCOUNT) {
                Ok((_, item)) => {
                    item.delete();
                    Ok(())
                }
                Err(e) if e.code() == ITEM_NOT_FOUND => Ok(()),
                Err(e) => Err(describe("delete from", e)),
            }
        }
    }
}

/// Bucket ships for macOS only. Elsewhere it builds, but cannot store secrets:
/// failing is better than quietly writing them in plaintext.
#[cfg(not(target_os = "macos"))]
mod platform {
    use super::SecretStore;

    pub struct Unsupported;

    pub fn store() -> Result<Unsupported, String> {
        Ok(Unsupported)
    }

    impl SecretStore for Unsupported {
        fn get(&self) -> Result<Option<Vec<u8>>, String> {
            Ok(None)
        }
        fn set(&self, _secret: &[u8]) -> Result<(), String> {
            Err("Bucket can only save credentials on macOS".to_string())
        }
        fn delete(&self) -> Result<(), String> {
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct FakeStore {
        secret: RefCell<Option<Vec<u8>>>,
        writes: RefCell<usize>,
        drops_writes: bool,
    }

    impl SecretStore for FakeStore {
        fn get(&self) -> Result<Option<Vec<u8>>, String> {
            Ok(self.secret.borrow().clone())
        }
        fn set(&self, secret: &[u8]) -> Result<(), String> {
            *self.writes.borrow_mut() += 1;
            if !self.drops_writes {
                *self.secret.borrow_mut() = Some(secret.to_vec());
            }
            Ok(())
        }
        fn delete(&self) -> Result<(), String> {
            *self.secret.borrow_mut() = None;
            Ok(())
        }
    }

    fn some(value: &str) -> Option<String> {
        Some(value.to_string())
    }

    fn all_three() -> Credentials {
        Credentials {
            sprout_video: some("sprout"),
            trello: some("key"),
            trello_token: some("token"),
        }
    }

    #[test]
    fn an_absent_field_keeps_the_stored_secret() {
        let store = FakeStore::default();
        update_in(&store, &all_three()).unwrap();

        let changes = Credentials {
            trello: some("new-key"),
            ..Default::default()
        };
        let expected = Credentials {
            trello: some("new-key"),
            ..all_three()
        };

        assert!(update_in(&store, &changes).unwrap() == expected);
        assert!(read_from(&store).unwrap() == expected);
    }

    #[test]
    fn an_empty_field_removes_only_that_secret() {
        let store = FakeStore::default();
        update_in(&store, &all_three()).unwrap();

        let changes = Credentials {
            trello: some(""),
            ..Default::default()
        };

        assert!(
            update_in(&store, &changes).unwrap()
                == Credentials {
                    trello: None,
                    ..all_three()
                }
        );
    }

    #[test]
    fn removing_the_last_secret_removes_the_item() {
        let store = FakeStore::default();
        update_in(
            &store,
            &Credentials {
                trello: some("key"),
                ..Default::default()
            },
        )
        .unwrap();
        update_in(
            &store,
            &Credentials {
                trello: some(""),
                ..Default::default()
            },
        )
        .unwrap();

        assert!(store.secret.borrow().is_none());
    }

    #[test]
    fn saving_unchanged_credentials_does_not_write() {
        let store = FakeStore::default();
        update_in(&store, &all_three()).unwrap();
        update_in(&store, &all_three()).unwrap();

        assert_eq!(*store.writes.borrow(), 1);
    }

    #[test]
    fn a_write_that_did_not_stick_is_an_error() {
        let store = FakeStore {
            drops_writes: true,
            ..Default::default()
        };

        assert!(update_in(&store, &all_three()).is_err());
    }

    #[test]
    fn damaged_contents_are_an_error_that_does_not_quote_them() {
        let store = FakeStore::default();
        *store.secret.borrow_mut() = Some(br#"{"trello":["super-secret"]}"#.to_vec());
        let error = read_from(&store).err().expect("must fail");
        assert!(!error.contains("super-secret"));

        *store.secret.borrow_mut() = Some(br#""super-secret""#.to_vec());
        let error = read_from(&store).err().expect("must fail");
        assert!(!error.contains("super-secret"));
    }

    /// The real Keychain API, against a throwaway keychain file so the
    /// developer's own is never touched.
    #[cfg(target_os = "macos")]
    #[test]
    fn a_real_keychain_round_trips_updates_and_deletes() {
        use security_framework::os::macos::keychain::CreateOptions;

        let dir = tempfile::tempdir().unwrap();
        let keychain = CreateOptions::new()
            .password("test")
            .create(dir.path().join("bucket-test.keychain"))
            .unwrap();
        let store = platform::Keychain(keychain);

        assert!(read_from(&store).unwrap() == Credentials::default());
        update_in(&store, &all_three()).unwrap();
        assert!(read_from(&store).unwrap() == all_three());

        update_in(
            &store,
            &Credentials {
                trello: some("changed"),
                ..Default::default()
            },
        )
        .unwrap();
        assert!(read_from(&store).unwrap().trello == some("changed"));

        let clear = Credentials {
            sprout_video: some(""),
            trello: some(""),
            trello_token: some(""),
        };
        update_in(&store, &clear).unwrap();
        assert!(store.get().unwrap().is_none());
    }
}
