use super::types::{JiraIssueLight, JiraVersion};
use napi::bindgen_prelude::*;
use napi_derive::napi;
use url::Url;

/// Generate a URL for a given Jira Issue object.
#[napi(js_name = "generateJiraWeblinkFromIssue")]
pub fn js_generate_jira_web_link_from_issue(jira_issue: JiraIssueLight) -> Result<String> {
    generate_jira_web_link_from_issue(&jira_issue)
}

/// Extract the `scheme://host[:port]` origin from a Jira API `self` URL.
///
/// Returns an error if the URL cannot be parsed or
/// has no host, since these values come from untrusted webhook payloads.
fn jira_base_url(self_url: &str) -> Result<String> {
    let url = Url::parse(self_url).map_err(|err| Error::new(Status::Unknown, err.to_string()))?;
    let host = url.host_str().ok_or_else(|| {
        Error::new(
            Status::InvalidArg,
            format!("Jira URL '{}' has no host", self_url),
        )
    })?;
    Ok(format!(
        "{}://{}{}",
        url.scheme(),
        host,
        url.port()
            .map_or(String::new(), |port| format!(":{}", port)),
    ))
}

pub fn generate_jira_web_link_from_issue(jira_issue: &JiraIssueLight) -> Result<String> {
    Ok(format!(
        "{}/browse/{}",
        jira_base_url(&jira_issue._self)?,
        jira_issue.key
    ))
}

/// Generate a URL for a given Jira Version object.
#[napi(js_name = "generateJiraWeblinkFromVersion")]
pub fn js_generate_jira_web_link_from_version(jira_version: JiraVersion) -> Result<String> {
    generate_jira_web_link_from_version(&jira_version)
}

pub fn generate_jira_web_link_from_version(jira_version: &JiraVersion) -> Result<String> {
    Ok(format!(
        "{}/projects/{}/versions/{}",
        jira_base_url(&jira_version._self)?,
        jira_version.project_id,
        jira_version.id
    ))
}
