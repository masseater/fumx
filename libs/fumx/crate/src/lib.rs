mod rule;
mod song;

pub use rule::{Report, Rule};
pub use song::{Bar, Meter, Mixer, Note, Role, Song, Track};
pub use vpa_lintframe::{NoOptions, Refused};

#[doc(hidden)]
pub mod __private {
    pub use vpa_lintframe as frame;

    pub use crate::rule::{OnSong, run};
}

#[macro_export]
macro_rules! plugin {
    ($($rule:ty),+ $(,)?) => {
        fn __fumx_rules() -> ::std::vec::Vec<$crate::__private::frame::Meta> {
            ::std::vec![$($crate::__private::frame::Meta::of::<$crate::__private::OnSong<$rule>>()),+]
        }

        fn __fumx_check(
            input: &$crate::__private::frame::Input<$crate::Song>,
            calls: &[$crate::__private::frame::Call],
        ) -> ::std::result::Result<
            ::std::vec::Vec<::std::vec::Vec<$crate::__private::frame::Finding>>,
            ::std::string::String,
        > {
            calls
                .iter()
                .map(|call| match call.name.as_str() {
                    $(<$rule as $crate::Rule>::NAME => {
                        $crate::__private::run::<$rule>(input, &call.options)
                    })+
                    name => Err(::std::format!("no rule {name}")),
                })
                .collect()
        }

        $crate::__private::frame::plugin!(rules: __fumx_rules, check: __fumx_check);
    };
}
