# Code for the post "Uruguai: como funciona a liga nacional"
# (https://twonil.wamorim.com/posts/2026-12-29-uruguai-a-liga-nacional/).
#
# It downloads the data from RSSSF (Rec.Sport.Soccer Statistics Foundation,
# https://www.rsssf.org/tablesu/) and builds every number, table and chart
# shown in the post.
#
# The post sources this file. Set `lang` to "pt" or "en" before sourcing to
# choose the language of labels and number formats. The tables and charts are
# functions, listed at the end of the file.

if (!exists("lang")) lang <- "pt"

library(dplyr)

# Helpers ----------------------------------------------------------------

# Pick the text for the current language
tr <- function(pt, en) if (lang == "pt") pt else en

decimal_mark <- tr(",", ".")

fmt_pct <- function(x) {
  paste0(format(round(100 * x, 1), nsmall = 1, decimal.mark = decimal_mark), "%")
}

fmt_num <- function(x, digits = 1) {
  format(round(x, digits), nsmall = digits, decimal.mark = decimal_mark)
}

# "4º" in Portuguese, "4th" in English
ordinal <- function(x) {
  if (lang == "pt") {
    return(paste0(x, "º"))
  }
  suffix <- c("th", "st", "nd", "rd", rep("th", 6))[x %% 10 + 1]
  suffix[x %% 100 %in% 11:13] <- "th"
  paste0(x, suffix)
}

# "a, b e c" in Portuguese, "a, b and c" in English
text_list <- function(x) {
  knitr::combine_words(x, and = tr(" e ", " and "), oxford_comma = FALSE)
}

# Colours of the country (the flag of Uruguay): blue, sky blue and the sun
country_blue <- "#0038a8"
country_sky <- "#7bb2dd"
country_sun <- "#fcd116"
country_sun_light <- "#fde98a"

# Reading RSSSF pages ------------------------------------------------------

rsssf_url <- "https://www.rsssf.org/tablesu/"

# Read an RSSSF page as a vector of text lines
read_rsssf <- function(page) {
  paste0(rsssf_url, page) |>
    rvest::read_html(encoding = "latin1") |>
    rvest::html_text() |>
    strsplit("\n") |>
    unlist() |>
    trimws(which = "right")
}

# A league table row: position, club, played, won, drawn, lost, goals, points
table_row <- paste0(
  "^\\s*(\\d+\\.)?\\s*(\\S.*?)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)",
  "\\s+(\\d+)-\\s*(\\d+)\\s+(\\d+)(\\s.*)?$"
)

# First league table found from line `from` onwards
first_table <- function(lines, from = 1) {
  lines <- lines[from:length(lines)]
  is_row <- grepl(table_row, lines)
  is_separator <- grepl("^[- ]+$", lines) & nzchar(trimws(lines))
  start <- which(is_row)[1]
  end <- start
  while (end < length(lines) && (is_row | is_separator)[end + 1]) {
    end <- end + 1
  }
  rows <- lines[start:end][is_row[start:end]]
  fields <- regmatches(rows, regexec(table_row, rows))
  tibble(
    club = purrr::map_chr(fields, 3),
    played = as.integer(purrr::map_chr(fields, 4)),
    won = as.integer(purrr::map_chr(fields, 5)),
    drawn = as.integer(purrr::map_chr(fields, 6)),
    lost = as.integer(purrr::map_chr(fields, 7)),
    goals_for = as.integer(purrr::map_chr(fields, 8)),
    goals_against = as.integer(purrr::map_chr(fields, 9)),
    points = as.integer(purrr::map_chr(fields, 10))
  )
}

# Clubs per season ---------------------------------------------------------

# Final tables from 1900 to 2000: one block per season in a single page
hist_lines <- read_rsssf("uruhist.html")
block_start <- grep("^\\d{4}:\\s*$", hist_lines)

seasons_old <- tibble(
  year = as.numeric(substr(hist_lines[block_start], 1, 4)),
  start = block_start,
  end = lead(block_start, default = length(hist_lines) + 1) - 1
) |>
  mutate(
    block = purrr::map2(start, end, \(s, e) hist_lines[s:e]),
    has_table = purrr::map_lgl(block, \(x) any(grepl(table_row, x)))
  ) |>
  filter(has_table) |>
  mutate(
    table = purrr::map(block, first_table),
    clubs = purrr::map_int(table, nrow),
    games = purrr::map_int(table, \(x) max(x$played))
  ) |>
  select(year, clubs, games)

# From 2001 onwards: one page per season
seasons_new <- tibble(
  page = c(
    sprintf("uru%02d.html", 1:9),
    sprintf("uru%d.html", 2010:2016),
    "uru2016a.html",
    sprintf("uru%d.html", 2017:2026)
  ),
  # 2015-16 ended in June 2016; "2016a" is the short season that followed
  year = c(2001:2016, 2016.5, 2017:2026)
) |>
  mutate(
    lines = purrr::map(page, read_rsssf),
    clubs = purrr::map_int(lines, \(x) nrow(first_table(x)))
  )

clubs_per_season <- bind_rows(
  seasons_old |> select(year, clubs),
  seasons_new |> select(year, clubs)
)

n_first <- clubs_per_season$clubs[clubs_per_season$year == 1900]
max_clubs <- max(clubs_per_season$clubs)
year_max_clubs <- clubs_per_season$year[which.max(clubs_per_season$clubs)]
clubs_1942_1968 <- clubs_per_season |>
  filter(year %in% 1942:1968) |>
  pull(clubs) |>
  unique()
clubs_since_2007 <- clubs_per_season |>
  filter(year >= 2007) |>
  pull(clubs) |>
  unique()

# Number of rounds from 1932 to 1993: games played divided by the number of
# opponents
rounds <- seasons_old |>
  filter(year %in% 1932:1993) |>
  mutate(rounds = games / (clubs - 1))
two_rounds <- sum(rounds$rounds == 2)
three_rounds <- rounds$year[rounds$rounds == 3]

# The 2026 season ----------------------------------------------------------

lines_2026 <- seasons_new$lines[[which(seasons_new$page == "uru2026.html")]]

# Table that follows a given heading in the 2026 page
table_2026 <- function(heading) {
  first_table(lines_2026, grep(heading, lines_2026)[1])
}

# Split "CD Maldonado (Maldonado)" into club and city
clean_clubs <- function(data) {
  data |>
    mutate(
      city = if_else(
        grepl("\\(", club),
        sub(".*\\((.*)\\).*", "\\1", club),
        "Montevideo"
      ),
      club = sub("\\s*\\(.*", "", club),
      club = sub("^(CA|CD|C) ", "", club),
      club = sub(" (FC|dF|CM|Club)$", "", club)
    )
}

apertura <- table_2026("^Torneo Apertura 2026$") |> clean_clubs()
group_a <- table_2026("^Grupo A$") |> clean_clubs()
group_b <- table_2026("^Grupo B$") |> clean_clubs()
clausura <- table_2026("^Torneo Clausura 2026$") |> clean_clubs()
annual <- table_2026("^Tabla Anual 2026$") |> clean_clubs()

position_of <- function(data, name) which(data$club == name)

# Clubs from outside Montevideo in 2026
outside <- annual |>
  mutate(position = row_number()) |>
  filter(city != "Montevideo")
outside_text <- text_list(paste0(outside$club, " (", outside$city, ")"))

# Champions ----------------------------------------------------------------

champion_lines <- read_rsssf("uruchamp.html")

# Keep the season list only; the page ends with totals by club
totals_start <- grep("^Professional Titles", champion_lines)[1]
champion_lines <- champion_lines[seq_len(totals_start - 1)]

champions <- tibble(line = champion_lines) |>
  mutate(
    # Section headings name the body that organised each championship
    organiser = case_when(
      grepl("^Federaci.n Uruguaya", line) ~ "FUF",
      grepl("^Consejo Provisorio", line) ~ "Consejo Provisorio",
      grepl("^(Uruguay Association|Liga Uruguaya|Asociaci.n Uruguaya)", line) ~ "AUF"
    )
  ) |>
  tidyr::fill(organiser) |>
  filter(grepl("^\\d{4}", line)) |>
  mutate(
    season = sub("^(\\S+).*", "\\1", line),
    year = as.integer(substr(season, 1, 4)),
    champion = trimws(sub("^\\S+\\s+", "", line)),
    # Drop notes such as "(transitional season)"
    champion = trimws(sub("\\s*\\(.*$", "", champion)),
    # "not played", "not finished", "not completed"
    champion = if_else(grepl("^not ", champion), NA_character_, champion),
    champion = case_match(
      champion,
      "Defensor" ~ "Defensor Sporting",
      "C.U.R.C.C." ~ "CURCC",
      .default = champion
    )
  ) |>
  filter(!is.na(champion)) |>
  select(season, year, organiser, champion)

# Peñarol and CURCC counted as one club
merge_curcc <- function(club) if_else(club == "CURCC", "Peñarol", club)

auf_champions <- champions |> filter(organiser == "AUF")

# Three ways of counting titles:
# - auf: championships organised by the AUF, Peñarol and CURCC as one club
# - all: adding the FUF championships and the Consejo Provisorio tournament
# - split: AUF championships, with CURCC as a separate club
count_auf <- auf_champions |>
  count(club = merge_curcc(champion), name = "auf")
count_all <- champions |>
  count(club = merge_curcc(champion), name = "all")
count_split <- auf_champions |>
  count(club = champion, name = "split")

title_counts <- count_split |>
  full_join(count_auf, by = "club") |>
  full_join(count_all, by = "club") |>
  arrange(desc(coalesce(auf, 0)), desc(split), club)

n_auf <- sum(title_counts$auf, na.rm = TRUE)
n_all <- sum(title_counts$all, na.rm = TRUE)
get_count <- function(club_name, column) {
  title_counts[[column]][title_counts$club == club_name]
}

# Concentration of titles --------------------------------------------------

big_two <- c("CURCC", "Peñarol", "Nacional")

n_big_two <- sum(auf_champions$champion %in% big_two)
share_auf <- mean(auf_champions$champion %in% big_two)
share_all <- mean(champions$champion %in% big_two)
share_split <- mean(auf_champions$champion %in% c("Peñarol", "Nacional"))

# Run of titles won by the two clubs at the start of the professional era
duopoly <- auf_champions |> filter(year %in% 1932:1975)
first_other <- auf_champions |>
  filter(year >= 1932, !champion %in% big_two) |>
  slice(1)

# Champions between 1987 and 1991
gap <- auf_champions |> filter(year %in% 1987:1991)
gap_text <- text_list(unique(gap$champion))

since_1992 <- auf_champions |> filter(year >= 1992)
others_since_1992 <- since_1992 |> filter(!champion %in% big_two)

# Herfindahl-Hirschman index of title shares
hhi <- function(clubs) sum((table(clubs) / length(clubs))^2)
hhi_auf <- hhi(merge_curcc(auf_champions$champion))
hhi_split <- hhi(auf_champions$champion)
hhi_all <- hhi(merge_curcc(champions$champion))
n_champions <- n_distinct(merge_curcc(auf_champions$champion))

# Charts and tables --------------------------------------------------------

# Common look of the echarts charts: site fonts and colours
ink <- "#282838"
font_text <- "'Source Serif 4', Georgia, serif"
font_display <- "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif"

style_chart <- function(chart, title, subtitle = NULL) {
  chart |>
    echarts4r::e_title(
      text = title,
      subtext = subtitle,
      textStyle = list(
        fontFamily = font_display, fontSize = 22, fontWeight = 700, color = ink
      ),
      subtextStyle = list(fontFamily = font_text, fontSize = 14, color = ink)
    ) |>
    echarts4r::e_text_style(fontFamily = font_text, color = ink, fontSize = 13) |>
    echarts4r::e_toolbox(show = FALSE)
}

axis_name_style <- list(fontFamily = font_text, fontSize = 14, color = ink)

# Number of clubs in each season
plot_clubs <- function() {
  changes <- tibble(
    year = c(1932, 1994, 2017),
    label = c(
      tr("Profissionalismo", "Professional era"),
      tr("Apertura e Clausura", "Apertura and Clausura"),
      "Intermedio"
    ),
    # Labels sit above the lines; the last one goes a row higher so that it
    # does not overlap its neighbour on narrow screens
    lift = c(0, 0, 18)
  )

  chart <- clubs_per_season |>
    echarts4r::e_charts(year, height = "440px") |>
    echarts4r::e_step(
      clubs,
      step = "end",
      name = tr("Clubes", "Clubs"),
      symbol = "none",
      lineStyle = list(width = 3)
    ) |>
    echarts4r::e_color(country_blue) |>
    echarts4r::e_legend(show = FALSE) |>
    echarts4r::e_x_axis(
      type = "value",
      min = 1900, max = 2030, interval = 20,
      name = tr("Temporada", "Season"),
      nameLocation = "middle", nameGap = 32,
      nameTextStyle = axis_name_style,
      axisLabel = list(
        formatter = htmlwidgets::JS("function (value) { return String(value); }"),
        showMaxLabel = FALSE
      )
    ) |>
    echarts4r::e_y_axis(
      min = 0, max = 24, interval = 4,
      name = tr("Clubes", "Clubs"),
      nameLocation = "middle", nameGap = 36,
      nameTextStyle = axis_name_style
    ) |>
    echarts4r::e_grid(top = 96, left = 60, right = 36, bottom = 56) |>
    echarts4r::e_tooltip(
      trigger = "axis",
      formatter = htmlwidgets::JS(sprintf(
        "function (params) {
          var p = params[0];
          return '<strong>' + Math.floor(p.value[0]) + '</strong><br>' +
            p.value[1] + ' %s';
        }",
        tr("clubes", "clubs")
      ))
    )

  # One dashed vertical line for each change of format. The label options go
  # inside each data item: options passed to e_mark_line() itself are shared
  # by all the lines of the series.
  for (k in seq_len(nrow(changes))) {
    chart <- chart |>
      echarts4r::e_mark_line(
        data = list(
          xAxis = changes$year[k],
          label = list(
            formatter = changes$label[k],
            position = "end",
            distance = 4,
            # Bottom padding pushes the text up
            padding = c(0, 0, changes$lift[k], 0),
            fontFamily = font_text,
            fontSize = 12,
            color = ink
          )
        ),
        symbol = "none",
        silent = TRUE,
        lineStyle = list(type = "dashed", color = "#808088", width = 1.5)
      )
  }

  chart |>
    style_chart(
      tr(
        "Número de clubes na primeira divisão do Uruguai",
        "Number of clubs in the Uruguayan top division"
      )
    )
}

# Leader of each part of the 2026 season
table_leaders <- function() {
  bind_rows(
    apertura |> slice(1) |> mutate(stage = "Torneo Apertura"),
    group_a |>
      slice(1) |>
      mutate(stage = paste("Torneo Intermedio,", tr("grupo A", "group A"))),
    group_b |>
      slice(1) |>
      mutate(stage = paste("Torneo Intermedio,", tr("grupo B", "group B"))),
    clausura |> slice(1) |> mutate(stage = "Torneo Clausura"),
    annual |> slice(1) |> mutate(stage = "Tabla Anual")
  ) |>
    select(stage, club, played, points) |>
    knitr::kable(
      col.names = c(
        tr("Etapa", "Stage"),
        tr("Primeiro colocado", "First place"),
        tr("Jogos", "Played"),
        tr("Pontos", "Points")
      ),
      align = "llrr"
    )
}

# Full aggregate table of 2026
table_annual <- function() {
  annual |>
    mutate(
      position = row_number(),
      goal_difference = goals_for - goals_against,
      city = if_else(city == "Montevideo", tr("Montevidéu", "Montevideo"), city)
    ) |>
    select(
      position, club, city, played, won, drawn, lost, goal_difference, points
    ) |>
    knitr::kable(
      col.names = if (lang == "pt") {
        c("", "Clube", "Cidade", "J", "V", "E", "D", "SG", "Pts")
      } else {
        c("", "Club", "City", "P", "W", "D", "L", "GD", "Pts")
      },
      align = "rllrrrrrr"
    )
}

# Titles by club, in the three counts
table_titles <- function() {
  title_counts |>
    mutate(
      across(c(auf, all, split), \(x) if_else(is.na(x), "–", as.character(x)))
    ) |>
    select(club, auf, all, split) |>
    knitr::kable(
      col.names = c(
        tr("Clube", "Club"),
        tr("Campeonatos da AUF", "AUF championships"),
        tr("Com os torneios do cisma", "With the schism tournaments"),
        tr("AUF, com o CURCC à parte", "AUF, with CURCC apart")
      ),
      align = "lrrr"
    )
}

# Champions by decade, AUF championships
plot_decades <- function() {
  others <- tr("Outros", "Others")

  decade_titles <- auf_champions |>
    mutate(
      decade = as.character(floor(year / 10) * 10),
      group = if_else(champion %in% big_two, champion, others)
    ) |>
    count(decade, group) |>
    tidyr::pivot_wider(names_from = group, values_from = n, values_fill = 0) |>
    arrange(decade)

  chart <- decade_titles |> echarts4r::e_charts(decade, height = "460px")
  for (club in c("Peñarol", "CURCC", "Nacional", others)) {
    chart <- chart |>
      echarts4r::e_bar_(
        club,
        stack = "titles",
        itemStyle = list(borderColor = "#ffffff", borderWidth = 1)
      )
  }

  chart |>
    echarts4r::e_color(c(country_sun, country_sun_light, country_blue, country_sky)) |>
    echarts4r::e_legend(
      bottom = 0,
      textStyle = list(fontFamily = font_text, fontSize = 13, color = ink)
    ) |>
    echarts4r::e_x_axis(
      name = tr("Década", "Decade"),
      nameLocation = "middle", nameGap = 32,
      nameTextStyle = axis_name_style
    ) |>
    echarts4r::e_y_axis(
      min = 0, max = 12, interval = 2,
      name = tr("Títulos", "Titles"),
      nameLocation = "middle", nameGap = 36,
      nameTextStyle = axis_name_style
    ) |>
    echarts4r::e_grid(top = 84, left = 60, right = 24, bottom = 92) |>
    echarts4r::e_tooltip(trigger = "axis", axisPointer = list(type = "shadow")) |>
    style_chart(
      tr("Campeões uruguaios por década", "Uruguayan champions by decade"),
      tr("Campeonatos organizados pela AUF", "Championships organised by the AUF")
    )
}

# Share of titles won by Peñarol (with CURCC) and Nacional in each period
table_periods <- function() {
  auf_champions |>
    mutate(
      period = case_when(
        year <= 1931 ~ tr("1900 a 1931 (amador)", "1900 to 1931 (amateur)"),
        year <= 1993 ~ tr(
          "1932 a 1993 (pontos corridos)",
          "1932 to 1993 (round-robin)"
        ),
        .default = tr(
          "1994 a 2026 (Apertura e Clausura)",
          "1994 to 2026 (Apertura and Clausura)"
        )
      )
    ) |>
    summarise(
      championships = n(),
      champions = n_distinct(merge_curcc(champion)),
      big_two_share = mean(champion %in% big_two),
      .by = period
    ) |>
    bind_rows(
      tibble(
        period = "Total",
        championships = n_auf,
        champions = n_champions,
        big_two_share = share_auf
      )
    ) |>
    mutate(big_two_share = fmt_pct(big_two_share)) |>
    knitr::kable(
      col.names = c(
        tr("Período", "Period"),
        tr("Campeonatos", "Championships"),
        tr("Campeões diferentes", "Different champions"),
        tr(
          "Títulos de Peñarol (com CURCC) e Nacional",
          "Titles won by Peñarol (with CURCC) and Nacional"
        )
      ),
      align = "lrrr"
    )
}
